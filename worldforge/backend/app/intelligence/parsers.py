"""Document text extraction with page provenance across supported formats.

Supported natively: PDF, DOCX, TXT, MD/Markdown, RTF, HTML/HTM.
Legacy binary `.doc`: gracefully flagged with conversion note (never executes macros).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class ExtractedPage:
    page_number: int | None
    text: str


@dataclass
class ParsedDocument:
    full_text: str
    pages: list[ExtractedPage] = field(default_factory=list)
    page_count: int | None = None
    word_count: int = 0
    warnings: list[str] = field(default_factory=list)
    headings: list[str] = field(default_factory=list)


def _detect_headings(text: str) -> list[str]:
    headings: list[str] = []
    for line in text.splitlines()[:400]:
        s = line.strip()
        if not s or len(s) > 120:
            continue
        if s.startswith("#"):
            headings.append(s.lstrip("#").strip())
        elif s.lower().startswith(("chapter ", "book ", "part ", "prologue", "epilogue")):
            headings.append(s)
    return headings[:40]


def _decode_text(raw: bytes) -> str:
    for enc in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace")


def parse_document(file_path: Path, ext: str | None = None) -> ParsedDocument:
    suffix = (ext or file_path.suffix).lower()
    warnings: list[str] = []
    pages: list[ExtractedPage] = []

    if suffix in (".txt", ".md", ".markdown"):
        text = _decode_text(file_path.read_bytes())
        pages = [ExtractedPage(page_number=1, text=text)]

    elif suffix == ".pdf":
        parsed_pdf = False
        try:
            import fitz  # PyMuPDF (optional high-speed extractor locally)

            with fitz.open(file_path) as doc:
                for idx, page in enumerate(doc, start=1):
                    pages.append(ExtractedPage(page_number=idx, text=page.get_text("text") or ""))
                parsed_pdf = True
        except ImportError:
            pass
        except Exception as exc:
            warnings.append(f"PyMuPDF failed ({exc}); trying pypdf fallback.")

        if not parsed_pdf:
            try:
                from pypdf import PdfReader

                reader = PdfReader(str(file_path))
                for idx, page in enumerate(reader.pages, start=1):
                    pages.append(ExtractedPage(page_number=idx, text=page.extract_text() or ""))
                parsed_pdf = True
            except ImportError:
                warnings.append("Neither PyMuPDF nor pypdf is installed; cannot extract PDF text.")
            except Exception as exc:
                warnings.append(f"Failed to parse PDF: {exc}")

        if parsed_pdf and all(not p.text.strip() for p in pages):
            warnings.append("PDF contains no selectable text (likely scanned images; OCR required).")

    elif suffix == ".docx":
        try:
            import docx

            doc = docx.Document(str(file_path))
            lines: list[str] = []
            for p in doc.paragraphs:
                txt = p.text.strip()
                if not txt:
                    continue
                style_name = (p.style.name or "").lower() if p.style else ""
                if style_name.startswith("heading"):
                    lines.append(f"## {txt}")
                else:
                    lines.append(txt)
            # Also include table cell content
            for table in doc.tables:
                for row in table.rows:
                    vals = [c.text.strip() for c in row.cells if c.text.strip()]
                    if vals:
                        lines.append(" | ".join(vals))
            full = "\n\n".join(lines)
            pages = [ExtractedPage(page_number=1, text=full)]
        except ImportError:
            warnings.append("python-docx is not installed; cannot extract DOCX text.")
        except Exception as exc:
            warnings.append(f"Failed to parse DOCX: {exc}")

    elif suffix == ".doc":
        warnings.append(
            "Legacy binary .doc format cannot be safely parsed in pure Python without LibreOffice conversion. Please convert to .docx or PDF."
        )
        pages = []

    elif suffix == ".rtf":
        try:
            from striprtf.striprtf import rtf_to_text

            raw = _decode_text(file_path.read_bytes())
            clean = rtf_to_text(raw)
            pages = [ExtractedPage(page_number=1, text=clean)]
        except ImportError:
            warnings.append("striprtf is not installed; cannot extract RTF text.")
        except Exception as exc:
            warnings.append(f"Failed to parse RTF: {exc}")

    elif suffix in (".html", ".htm"):
        try:
            from bs4 import BeautifulSoup

            raw = _decode_text(file_path.read_bytes())
            soup = BeautifulSoup(raw, "html.parser")
            for tag in soup(["script", "style", "noscript"]):
                tag.decompose()
            clean = soup.get_text("\n", strip=True)
            pages = [ExtractedPage(page_number=1, text=clean)]
        except ImportError:
            warnings.append("beautifulsoup4 is not installed; cannot extract HTML text.")
        except Exception as exc:
            warnings.append(f"Failed to parse HTML: {exc}")

    else:
        warnings.append(f"Unsupported file extension: '{suffix}'.")

    full_text = "\n\n".join(p.text for p in pages if p.text.strip())
    wc = len(full_text.split()) if full_text.strip() else 0
    return ParsedDocument(
        full_text=full_text,
        pages=pages,
        page_count=len(pages) if pages else None,
        word_count=wc,
        warnings=warnings,
        headings=_detect_headings(full_text),
    )
