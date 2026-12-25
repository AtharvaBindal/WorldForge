import io
import os
import tempfile
import zipfile

import pytest
from fastapi.testclient import TestClient

_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp.close()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp.name.replace(os.sep, '/')}"
os.environ["SEED_DEMO_DATA"] = "true"

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    try:
        os.unlink(_tmp.name)
    except OSError:
        pass


def test_health_and_seed(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    worlds = client.get("/api/worlds").json()
    assert len(worlds) >= 1
    assert worlds[0]["name"] == "Helios Drift"
    assert worlds[0]["stats"]["document_count"] == 8
    assert worlds[0]["stats"]["folder_count"] == 5
    assert worlds[0]["stats"]["link_count"] >= 6


def test_world_crud_and_cascade(client: TestClient):
    created = client.post(
        "/api/worlds",
        json={"name": "Ashfall Basin", "genre": "Dark Fantasy", "description": "Volcanic valley", "accent_color": "amber"},
    )
    assert created.status_code == 201
    wid = created.json()["id"]

    updated = client.patch(f"/api/worlds/{wid}", json={"name": "Ashfall Reborn"})
    assert updated.status_code == 200
    assert updated.json()["name"] == "Ashfall Reborn"

    bad = client.post("/api/worlds", json={"name": "   "})
    assert bad.status_code == 422

    f = client.post(f"/api/worlds/{wid}/folders", json={"name": "Citadels"}).json()
    d = client.post(f"/api/worlds/{wid}/documents", json={"title": "Cinder Keep", "doc_type": "location", "folder_id": f["id"]}).json()
    assert d["folder_id"] == f["id"]

    deleted = client.delete(f"/api/worlds/{wid}")
    assert deleted.status_code == 204
    assert client.get(f"/api/worlds/{wid}").status_code == 404
    assert client.get(f"/api/documents/{d['id']}").status_code == 404


def test_folder_nesting_cycle_guard_and_safe_delete(client: TestClient):
    wid = client.post("/api/worlds", json={"name": "Folder Test World"}).json()["id"]
    f1 = client.post(f"/api/worlds/{wid}/folders", json={"name": "Parent"}).json()
    f2 = client.post(f"/api/worlds/{wid}/folders", json={"name": "Child", "parent_folder_id": f1["id"]}).json()
    doc = client.post(
        f"/api/worlds/{wid}/documents",
        json={"title": "Nested Note", "doc_type": "note", "folder_id": f2["id"], "content": {"body": "one two three"}},
    ).json()

    assert client.patch(f"/api/folders/{f1['id']}", json={"parent_folder_id": f2["id"]}).status_code == 400
    assert client.patch(f"/api/folders/{f1['id']}", json={"parent_folder_id": f1["id"]}).status_code == 400

    del_res = client.delete(f"/api/folders/{f1['id']}")
    assert del_res.status_code == 200
    assert del_res.json()["reparented_folders"] == 1

    del_child = client.delete(f"/api/folders/{f2['id']}")
    assert del_child.status_code == 200
    assert del_child.json()["reparented_documents"] == 1
    assert client.get(f"/api/documents/{doc['id']}").json()["folder_id"] is None

    client.delete(f"/api/worlds/{wid}")


def test_document_search_duplicate_and_preferences(client: TestClient):
    wid = client.get("/api/worlds").json()[0]["id"]

    res = client.get(f"/api/worlds/{wid}/search", params={"q": "astrolabe"})
    assert res.status_code == 200
    titles = [d["title"] for d in res.json()["documents"]]
    assert "Nadia Solis" in titles
    assert "Glasshook Observatory" in titles

    created = client.post(
        f"/api/worlds/{wid}/documents",
        json={
            "title": "Temp Test Doc",
            "doc_type": "lore",
            "summary": "Short sum",
            "aliases": ["Temp Alias"],
            "tags": ["qa"],
            "properties": [{"id": "p1", "name": "Era", "prop_type": "text", "value": "First", "options": []}],
            "content": {"body": "Hello world forge"},
        },
    ).json()
    assert created["word_count"] == 5
    assert created["aliases"] == ["Temp Alias"]
    assert created["tags"] == ["qa"]

    # Search hits alias too
    assert any(d["id"] == created["id"] for d in client.get(f"/api/worlds/{wid}/search", params={"q": "Temp Alias"}).json()["documents"])

    dup = client.post(f"/api/documents/{created['id']}/duplicate").json()
    assert dup["title"] == "Temp Test Doc (Copy)"

    client.delete(f"/api/documents/{created['id']}")
    client.delete(f"/api/documents/{dup['id']}")

    assert client.put(
        "/api/preferences/ui_settings",
        json={"value": {"font_scale": "lg", "editor_width": "wide", "sidebar_compact": True}},
    ).status_code == 200
    assert client.get("/api/preferences").json()["ui_settings"]["font_scale"] == "lg"


def test_phase2_and_phase3_apis(client: TestClient):
    wid = client.get("/api/worlds").json()[0]["id"]

    # Custom entity types
    types = client.get(f"/api/worlds/{wid}/types").json()
    assert len(types) >= 7
    custom = client.post(f"/api/worlds/{wid}/types", json={"label": "Spell", "color": "#a855f7", "subtypes": ["Arcane", "Civic"]})
    assert custom.status_code == 201
    assert client.delete(f"/api/types/{custom.json()['id']}").status_code == 204

    # Graph + time-sliced links + backlinks
    graph_all = client.get(f"/api/worlds/{wid}/graph").json()
    assert len(graph_all["nodes"]) == 8
    assert len(graph_all["edges"]) >= 6

    graph_early = client.get(f"/api/worlds/{wid}/graph", params={"year": 370, "include_mentions": False}).json()
    graph_late = client.get(f"/api/worlds/{wid}/graph", params={"year": 420, "include_mentions": False}).json()
    assert len(graph_late["edges"]) > len(graph_early["edges"])

    nadia = next(d for d in client.get(f"/api/worlds/{wid}/documents").json() if d["title"] == "Nadia Solis")
    bl = client.get(f"/api/documents/{nadia['id']}/backlinks").json()
    assert len(bl["outgoing"]) >= 1
    assert len(bl["incoming"]) >= 1

    # Versions + restore + comments
    v = client.post(f"/api/documents/{nadia['id']}/versions", json={"label": "QA Snap"}).json()
    assert len(client.get(f"/api/documents/{nadia['id']}/versions").json()) >= 1
    assert client.post(f"/api/documents/{nadia['id']}/versions/{v['id']}/restore").status_code == 200

    cm = client.post(f"/api/documents/{nadia['id']}/comments", json={"author": "QA", "body": "Check age"}).json()
    assert client.patch(f"/api/comments/{cm['id']}", json={"resolved": True}).json()["resolved"] is True
    assert client.delete(f"/api/comments/{cm['id']}").status_code == 204

    # Archive & restore
    temp = client.post(f"/api/worlds/{wid}/documents", json={"title": "Archive Me", "doc_type": "note"}).json()
    assert client.post(f"/api/documents/{temp['id']}/archive").status_code == 200
    assert any(d["id"] == temp["id"] for d in client.get(f"/api/worlds/{wid}/archive").json())
    assert client.post(f"/api/documents/{temp['id']}/restore").status_code == 200
    client.delete(f"/api/documents/{temp['id']}")

    # Timelines, Maps, Tool records, Diagnostics
    assert len(client.get(f"/api/worlds/{wid}/timelines").json()) >= 1
    assert len(client.get(f"/api/worlds/{wid}/maps").json()) >= 1
    assert len(client.get(f"/api/worlds/{wid}/tool-records").json()) >= 5
    diag = client.get(f"/api/worlds/{wid}/diagnostics").json()
    assert "daily_question" in diag

    # Import preview + ZIP export
    prev = client.post(
        f"/api/worlds/{wid}/import",
        json={"items": [{"title": "Nadia Solis", "doc_type": "character", "body": "dup test"}], "commit": False},
    ).json()
    assert prev["duplicate_count"] == 1

    zip_res = client.get(f"/api/worlds/{wid}/export")
    assert zip_res.status_code == 200
    zf = zipfile.ZipFile(io.BytesIO(zip_res.content))
    names = zf.namelist()
    assert "world.json" in names
    assert any(n.endswith(".md") for n in names)
