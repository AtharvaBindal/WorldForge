"""Comprehensive tests for WorldForge Autonomous Story Intelligence Engine (Milestones 2–8)."""

from __future__ import annotations

import asyncio
import io
import json
import zipfile
from pathlib import Path

import docx
import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.intelligence.organizer import assign_reading_order, chunk_pages, extract_structure_metadata
from app.intelligence.parsers import ExtractedPage, parse_document
from app.intelligence.pipeline import run_document_seven_passes
from app.intelligence.providers.base import (
    AIProviderAdapter,
    AIProviderError,
    AIProviderErrorKind,
    AIRequest,
    AIResponse,
    ModelCapabilities,
    RoutingMode,
    TaskType,
)
from app.intelligence.providers.ollama import OllamaAdapter
from app.intelligence.query import answer_universe_question
from app.intelligence.router import AIRouter, NoAvailableProviderError
from app.intelligence.zip_security import UnsafeArchiveError, safe_extract_zip
from app.main import app
from app.models import CardLink, Document, TimelineEvent, World
from app.models_intelligence import (
    AIProviderConfig,
    AIUsageLog,
    ChapterPassRun,
    ContinuityIssue,
    EntityProvenance,
    ImportChunk,
    ImportDocument,
    ImportJob,
)
from app.worker import recover_expired_jobs


@pytest.fixture()
def isolated_env(tmp_path: Path, monkeypatch):
    """Isolated SQLite DB + encryption key for API and pipeline tests."""
    db_file = tmp_path / "intel_test.db"
    engine = create_engine(f"sqlite:///{db_file}", connect_args={"check_same_thread": False})
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    monkeypatch.setenv("WORLDFORGE_ENCRYPTION_KEY", Fernet.generate_key().decode("ascii"))

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)
    yield client, TestingSession, tmp_path
    app.dependency_overrides.clear()
    engine.dispose()


def _make_zip_bytes(entries: dict[str, bytes]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, data in entries.items():
            zf.writestr(name, data)
    return buf.getvalue()


# ---------- 1. ZIP Security Tests ----------

def test_zip_security_nested_and_unsupported(tmp_path: Path):
    zbytes = _make_zip_bytes(
        {
            "Book 1/Chapter 2 - Harbor.md": b"# Chapter 2\nKael sails north.",
            "Book 1/ignored.exe": b"binary",
            "__MACOSX/._ghost.md": b"junk",
            "Characters/Kael.txt": b"Kael is a navigator.",
        }
    )
    zpath = tmp_path / "safe.zip"
    zpath.write_bytes(zbytes)
    extracted, skipped = safe_extract_zip(zpath, tmp_path / "out")
    paths = {e.source_path for e in extracted}
    assert paths == {"Book 1/Chapter 2 - Harbor.md", "Characters/Kael.txt"}
    assert skipped == ["Book 1/ignored.exe"]


def test_zip_security_blocks_path_traversal(tmp_path: Path):
    zbytes = _make_zip_bytes({"../../evil.txt": b"escape attempt"})
    zpath = tmp_path / "traversal.zip"
    zpath.write_bytes(zbytes)
    with pytest.raises(UnsafeArchiveError, match="path traversal"):
        safe_extract_zip(zpath, tmp_path / "out")


def test_zip_security_blocks_zip_bomb_ratio(tmp_path: Path):
    # 2 MB of zeros compresses > 1000:1, exceeding MAX_COMPRESSION_RATIO (120:1)
    zbytes = _make_zip_bytes({"Book 1/chapter_1.txt": b"\x00" * (2 * 1024 * 1024)})
    zpath = tmp_path / "bomb.zip"
    zpath.write_bytes(zbytes)
    with pytest.raises(UnsafeArchiveError, match="compression ratio"):
        safe_extract_zip(zpath, tmp_path / "out")


def test_zip_security_blocks_corrupted_archive(tmp_path: Path):
    bad = tmp_path / "bad.zip"
    bad.write_bytes(b"not a zip file at all")
    with pytest.raises(UnsafeArchiveError, match="not a valid ZIP"):
        safe_extract_zip(bad, tmp_path / "out")


# ---------- 2. Multi-Format Parsers ----------

def test_parsers_txt_md_html_rtf_docx_doc(tmp_path: Path):
    # HTML strips scripts/styles
    html_p = tmp_path / "page.html"
    html_p.write_text(
        "<html><head><style>body{color:red}</style><script>alert(1)</script></head>"
        "<body><h1>Chapter 1</h1><p>Astra burns bright.</p></body></html>",
        encoding="utf-8",
    )
    parsed_html = parse_document(html_p)
    assert "Astra burns bright." in parsed_html.full_text
    assert "alert(1)" not in parsed_html.full_text

    # RTF
    rtf_p = tmp_path / "note.rtf"
    rtf_p.write_text(r"{\rtf1\ansi\deff0 {\fonttbl {\f0 Courier;}}Hello RTF world.}", encoding="utf-8")
    assert "Hello RTF world." in parse_document(rtf_p).full_text

    # DOCX (headings + table)
    docx_p = tmp_path / "ch.docx"
    d = docx.Document()
    d.add_heading("Chapter 3: Ash", level=1)
    d.add_paragraph("The glass harbor cracked at dawn.")
    tbl = d.add_table(rows=1, cols=2)
    tbl.cell(0, 0).text = "Faction"
    tbl.cell(0, 1).text = "Tide Wardens"
    d.save(str(docx_p))
    parsed_docx = parse_document(docx_p)
    assert "## Chapter 3: Ash" in parsed_docx.full_text
    assert "Faction | Tide Wardens" in parsed_docx.full_text

    # Legacy .doc gracefully warns
    doc_p = tmp_path / "legacy.doc"
    doc_p.write_bytes(b"\xd0\xcf\x11\xe0legacy")
    parsed_doc = parse_document(doc_p)
    assert parsed_doc.warnings and "convert" in parsed_doc.warnings[0].lower()


def test_parser_pdf_with_pypdf(tmp_path: Path):
    # Minimal valid 1-page PDF with selectable text
    pdf_bytes = (
        b"%PDF-1.4\n"
        b"1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n"
        b"2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n"
        b"3 0 obj<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> "
        b"/MediaBox [0 0 612 792] /Contents 5 0 R >>endobj\n"
        b"4 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n"
        b"5 0 obj<< /Length 49 >>stream\nBT /F1 18 Tf 50 700 Td (Chapter 1 Skyfall) Tj ET\nendstream\nendobj\n"
        b"xref\n0 6\n0000000000 65535 f \n"
        b"0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n"
        b"0000000241 00000 n \n0000000309 00000 n \n"
        b"trailer<< /Size 6 /Root 1 0 R >>\nstartxref\n408\n%%EOF\n"
    )
    pdf_p = tmp_path / "sample.pdf"
    pdf_p.write_bytes(pdf_bytes)
    parsed = parse_document(pdf_p)
    assert parsed.page_count == 1
    assert "Skyfall" in parsed.full_text


# ---------- 3. Organizer & Reading Order vs Chronology ----------

def test_organizer_reading_order_and_chronology_separation(tmp_path: Path):
    items = []
    specs = [
        ("Book 1/Chapter 10 - Finale.md", "# Chapter 10\nSet in Year 410 AE."),
        ("Book 1/Chapter 2 - Crossing.md", "# Chapter 2\nA flashback to Year 120 AE."),
        ("Characters/Lyra.md", "# Lyra\nChronomancer profile."),
        ("Book 1/untitled_scene.md", "A quiet dusk fell across the quay."),
    ]
    for src, text in specs:
        p = tmp_path / Path(src).name
        p.write_text(text, encoding="utf-8")
        parsed = parse_document(p)
        meta = extract_structure_metadata(src, Path(src).name, parsed)
        items.append((src, meta))

    assign_reading_order(items)
    by_path = dict(items)

    # Ch 2 MUST precede Ch 10 despite alphabetical sorting
    assert by_path["Book 1/Chapter 2 - Crossing.md"].reading_order_index == 1
    assert by_path["Book 1/Chapter 10 - Finale.md"].reading_order_index == 2
    # In-universe chronology is preserved separately!
    assert by_path["Book 1/Chapter 2 - Crossing.md"].chronology_year == 120
    assert by_path["Book 1/Chapter 10 - Finale.md"].chronology_year == 410
    assert by_path["Characters/Lyra.md"].doc_kind == "character_profile"
    assert by_path["Characters/Lyra.md"].reading_order_index is None

    chunks = chunk_pages([ExtractedPage(page_number=1, text="A " * 1200), ExtractedPage(page_number=2, text="B " * 1200)], target_chars=2600)
    assert len(chunks) >= 2
    assert chunks[0].page_start == 1
    assert chunks[-1].page_end == 2


# ---------- 4. AI Router Fallback & Ollama Offline ----------

class _StubAdapter(AIProviderAdapter):
    def __init__(self, name: str, is_local: bool, fail_kind: AIProviderErrorKind | None = None, payload: dict | None = None):
        self.provider_name = name
        self.is_local = is_local
        self._fail_kind = fail_kind
        self._payload = payload or {}

    async def health_check(self) -> bool:
        return self._fail_kind is None

    async def list_models(self) -> list[ModelCapabilities]:
        return [ModelCapabilities(model_id=f"{self.provider_name}-test", context_window=8192, is_local=self.is_local)]

    async def generate(self, request: AIRequest) -> AIResponse:
        if self._fail_kind is not None:
            raise AIProviderError(f"{self.provider_name} failed", kind=self._fail_kind, provider=self.provider_name)
        return AIResponse(
            raw_text=json.dumps(self._payload),
            parsed_json=self._payload,
            provider=self.provider_name,
            model=f"{self.provider_name}-test",
            execution_location="local" if self.is_local else "cloud",
            input_tokens=100,
            output_tokens=50,
            estimated_cost_usd=0.0 if self.is_local else 0.002,
        )


def test_router_fallback_and_usage_logging(isolated_env):
    _client, SessionLocal, _tmp = isolated_env
    db = SessionLocal()
    try:
        router = AIRouter(
            db,
            override_adapters=[
                _StubAdapter("ollama", True, fail_kind=AIProviderErrorKind.UNAVAILABLE),
                _StubAdapter("openai", False, fail_kind=AIProviderErrorKind.RATE_LIMITED),
                _StubAdapter("gemini", False, payload={"ok": True}),
            ],
        )
        res = asyncio.run(
            router.route(AIRequest(task=TaskType.READING, system_prompt="sys", untrusted_content="hi"))
        )
        assert res.provider == "gemini"
        logs = db.query(AIUsageLog).order_by(AIUsageLog.created_at.asc()).all()
        assert len(logs) == 3
        assert logs[0].success is False and logs[0].error_kind == "unavailable"
        assert logs[1].success is False and logs[1].error_kind == "rate_limited"
        assert logs[2].success is True and logs[2].provider == "gemini"

        # All providers fail -> NoAvailableProviderError
        bad_router = AIRouter(db, override_adapters=[_StubAdapter("ollama", True, fail_kind=AIProviderErrorKind.UNAVAILABLE)])
        with pytest.raises(NoAvailableProviderError):
            asyncio.run(bad_router.route(AIRequest(task=TaskType.READING, system_prompt="s", untrusted_content="u")))
    finally:
        db.close()


def test_ollama_offline_graceful_status(isolated_env):
    client, _SessionLocal, _tmp = isolated_env
    # Unreachable port returns reachable=False cleanly without 500
    res = client.get("/api/ai/ollama/status?endpoint=http://127.0.0.1:19999")
    assert res.status_code == 200
    data = res.json()
    assert data["reachable"] is False
    assert data["models"] == []


# ---------- 5. Full 7-Pass Pipeline -> Existing WorldForge Tables ----------

class _DeterministicSevenPassAdapter(AIProviderAdapter):
    """Test-only deterministic adapter returning schema-valid outputs for passes 1..6."""

    provider_name = "test-stub"
    is_local = True

    def __init__(self, existing_kael_id: str):
        self.existing_kael_id = existing_kael_id
        self.calls: list[TaskType] = []

    async def health_check(self) -> bool:
        return True

    async def list_models(self) -> list[ModelCapabilities]:
        return [ModelCapabilities(model_id="deterministic-v1", context_window=32768, is_local=True)]

    async def generate(self, request: AIRequest) -> AIResponse:
        self.calls.append(request.task)
        if request.task == TaskType.READING:
            data = {
                "chapter_summary": "Kael returns to Glass Harbor and meets Mara.",
                "pov_character": "Kael",
                "primary_location": "Glass Harbor",
                "time_anchor": "Year 412 AE",
                "key_developments": ["Kael allies with Mara"],
                "confidence": 0.9,
            }
        elif request.task == TaskType.EXTRACTION:
            data = {
                "entities": [
                    {"name": "Kael", "entity_type": "character", "aliases": ["The Tidewalker"], "description": "Returned captain.", "evidence_quote": "Kael stepped onto the pier.", "page_ref": "p.1"},
                    {"name": "Mara", "entity_type": "character", "aliases": [], "description": "Harbor archivist.", "evidence_quote": "Mara opened the brass ledger.", "page_ref": "p.1"},
                ],
                "relationships": [
                    {"source_name": "Kael", "target_name": "Mara", "relation_label": "ally of", "kind": "alliance", "since_year": 412, "evidence_quote": "They swore an oath."}
                ],
                "events": [
                    {"title": "Oath at Glass Harbor", "summary": "Kael and Mara ally.", "participants": ["Kael", "Mara"], "year": 412}
                ],
                "facts": [{"subject": "Kael", "claim": "Was spotted alive in Year 412.", "evidence_quote": "Kael stepped onto the pier."}],
                "confidence": 0.9,
            }
        elif request.task == TaskType.CLASSIFICATION:
            data = {
                "classified_facts": [{"subject": "Kael", "claim": "Alive in Year 412.", "fact_class": "contradiction", "source_perspective": "narrator"}],
                "confidence": 0.85,
            }
        elif request.task == TaskType.ENTITY_RESOLUTION:
            data = {
                "resolutions": [
                    {"extracted_name": "Kael", "entity_type": "character", "matched_doc_id": self.existing_kael_id, "resolution": "existing_match", "confidence": 0.95},
                    {"extracted_name": "Mara", "entity_type": "character", "resolution": "new_entity", "confidence": 0.9},
                ],
                "confidence": 0.92,
            }
        elif request.task == TaskType.CONTINUITY:
            data = {
                "findings": [
                    {
                        "classification": "possible_contradiction",
                        "description": "Kael was recorded dead in Year 400 but appears alive in Year 412.",
                        "entity_names": ["Kael"],
                        "evidence_quotes": ["Kael stepped onto the pier."],
                        "confidence": 0.8,
                        "suggested_resolution": "Check for resurrection, twin, or unreliable chronicle.",
                    }
                ],
                "confidence": 0.8,
            }
        elif request.task == TaskType.VALIDATION:
            data = {
                "decisions": [
                    {"item_label": "Kael", "item_kind": "entity", "approved": True, "epistemic_status": "ai_interpretation", "confidence": 0.9},
                    {"item_label": "Mara", "item_kind": "entity", "approved": True, "epistemic_status": "ai_interpretation", "confidence": 0.9},
                ],
                "confidence": 0.9,
            }
        else:
            data = {}
        return AIResponse(
            raw_text=json.dumps(data),
            parsed_json=data,
            provider="test-stub",
            model="deterministic-v1",
            execution_location="local",
            input_tokens=200,
            output_tokens=100,
            estimated_cost_usd=0.0,
        )


def test_full_seven_pass_pipeline_and_existing_ui_compatibility(isolated_env, monkeypatch):
    client, SessionLocal, _tmp = isolated_env
    w = client.post("/api/worlds", json={"name": "Test Universe"}).json()
    kael_doc = client.post(
        f"/api/worlds/{w['id']}/documents",
        json={"title": "Kael", "doc_type": "character", "summary": "Original canon summary.", "content": {"body": "<p>Canon bio.</p>"}},
    ).json()

    db = SessionLocal()
    try:
        job = ImportJob(world_id=w["id"], archive_filename="book1.zip", status="processing", total_chapters=1)
        db.add(job)
        db.flush()
        imp_doc = ImportDocument(
            job_id=job.id,
            world_id=w["id"],
            source_path="Book 1/ch1.md",
            filename="ch1.md",
            ext=".md",
            sha256="abc123",
            doc_kind="chapter",
            reading_order_index=1,
            chronology_year=412,
            status="pending",
        )
        db.add(imp_doc)
        db.flush()
        db.add(ImportChunk(import_doc_id=imp_doc.id, chunk_index=0, page_start=1, page_end=1, text="Kael stepped onto the pier. Mara opened the brass ledger."))
        db.commit()

        adapter = _DeterministicSevenPassAdapter(kael_doc["id"])
        runs = asyncio.run(run_document_seven_passes(db, job, imp_doc, AIRouter(db, override_adapters=[adapter])))
        assert [r.pass_key for r in runs] == [
            "reading",
            "extraction",
            "classification",
            "entity_resolution",
            "continuity",
            "validation",
            "export",
        ]
        assert all(r.status == "completed" for r in runs)
        assert imp_doc.status == "completed"
        # Existing Kael canon summary was NOT overwritten!
        refreshed_kael = db.query(Document).filter(Document.id == kael_doc["id"]).first()
        assert refreshed_kael.summary == "Original canon summary."
        assert "The Tidewalker" in refreshed_kael.aliases_json
        assert db.query(EntityProvenance).filter(EntityProvenance.entity_doc_id == kael_doc["id"]).count() == 1
        assert db.query(Document).filter(Document.world_id == w["id"], Document.title == "Mara").count() == 1
        assert db.query(CardLink).filter(CardLink.world_id == w["id"]).count() == 1
        assert db.query(TimelineEvent).count() == 1
        assert db.query(ContinuityIssue).filter(ContinuityIssue.world_id == w["id"]).count() == 1
    finally:
        db.close()

    # Verify existing WorldForge endpoints surface exported records seamlessly
    graph = client.get(f"/api/worlds/{w['id']}/graph").json()
    assert {n["label"] for n in graph["nodes"]} >= {"Kael", "Mara"}
    assert len(graph["edges"]) == 1

    # Continuity review API
    issues = client.get(f"/api/intelligence/worlds/{w['id']}/continuity").json()
    assert len(issues) == 1
    assert issues[0]["classification"] == "possible_contradiction"
    patched = client.patch(f"/api/intelligence/continuity/{issues[0]['id']}", json={"review_status": "intentional"}).json()
    assert patched["review_status"] == "intentional"

    # Provenance API
    prov = client.get(f"/api/intelligence/worlds/{w['id']}/provenance/{kael_doc['id']}").json()
    assert len(prov) == 1

    # Source-backed Q&A offline fallback (point Ollama to unreachable port -> never fabricates!)
    monkeypatch.setattr("app.intelligence.router.OLLAMA_BASE_URL", "http://127.0.0.1:19999")
    ask = client.post(f"/api/intelligence/worlds/{w['id']}/ask", json={"question": "Who is Mara?"}).json()
    assert ask["used_ai"] is False
    assert any("Mara" in s["title"] for s in ask["sources"])


# ---------- 6. End-to-End ZIP Upload, Dedupe, Bridge API, Job Controls & Crash Recovery ----------

def test_zip_upload_dedupe_bridge_and_controls(isolated_env):
    client, SessionLocal, _tmp = isolated_env
    w = client.post("/api/worlds", json={"name": "Archive World"}).json()

    zbytes = _make_zip_bytes(
        {
            "Book 1/Chapter 10.md": b"# Chapter 10\nEnding scene Year 500 AE.",
            "Book 1/Chapter 2.md": b"# Chapter 2\nEarly scene Year 120 AE.",
            "Book 1/Chapter 2 copy.md": b"# Chapter 2\nEarly scene Year 120 AE.",  # exact in-archive dup
        }
    )
    up = client.post(
        f"/api/intelligence/worlds/{w['id']}/upload-zip",
        files={"file": ("universe.zip", zbytes, "application/zip")},
        data={"auto_mode": "false", "routing_mode": "local_first"},
    )
    assert up.status_code == 201
    job = up.json()
    assert job["status"] == "awaiting_confirmation"
    # In-archive duplicate must NOT be counted twice in total_chapters
    assert job["total_chapters"] == 2
    manifest = job["manifest"]
    dup_items = [m for m in manifest if m["is_duplicate_of"]]
    assert len(dup_items) == 1

    # Re-uploading same content via Bridge API flags duplicate immediately
    bridge = client.post(
        f"/api/intelligence/worlds/{w['id']}/bridge-import",
        json={
            "source_url": "https://example.com/ch2",
            "title": "Chapter 2",
            "content": "# Chapter 2\nEarly scene Year 120 AE.",
            "auto_start": True,
        },
    )
    assert bridge.status_code == 201
    assert bridge.json()["total_chapters"] == 0
    assert bridge.json()["manifest"][0]["is_duplicate_of"] is not None

    # Job lifecycle controls
    assert client.post(f"/api/intelligence/jobs/{job['id']}/start").json()["status"] == "queued"
    assert client.post(f"/api/intelligence/jobs/{job['id']}/pause").json()["status"] == "paused"
    assert client.post(f"/api/intelligence/jobs/{job['id']}/resume").json()["status"] == "queued"
    assert client.post(f"/api/intelligence/jobs/{job['id']}/cancel").json()["status"] == "cancelled"
    assert client.post(f"/api/intelligence/jobs/{job['id']}/resume").status_code == 409

    # Crash recovery check
    db = SessionLocal()
    try:
        stale = ImportJob(world_id=w["id"], archive_filename="stale.zip", status="processing", locked_at=None)
        db.add(stale)
        db.commit()
        assert recover_expired_jobs(db) == 1
        db.refresh(stale)
        assert stale.status == "queued"
    finally:
        db.close()


def test_encrypted_api_key_vault_never_exposes_plaintext(isolated_env):
    client, _SessionLocal, _tmp = isolated_env
    res = client.post(
        "/api/ai/keys",
        json={"provider_name": "openai", "label": "Primary", "api_key": "sk-super-secret-value-9876"},
    )
    assert res.status_code == 201
    body = res.json()
    assert "super-secret" not in json.dumps(body)
    assert body["last4"].endswith("9876")

    listed = client.get("/api/ai/providers").json()
    assert "super-secret" not in json.dumps(listed)

    del_res = client.delete(f"/api/ai/keys/{body['id']}")
    assert del_res.status_code == 204
