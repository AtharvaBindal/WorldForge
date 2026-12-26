"""Safe ZIP extraction with ZIP-bomb, compression-ratio, and path-traversal guards."""

from __future__ import annotations

import hashlib
import os
import zipfile
from dataclasses import dataclass
from pathlib import Path

SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".doc", ".txt", ".md", ".markdown", ".rtf", ".html", ".htm"}

MAX_ARCHIVE_BYTES = 150 * 1024 * 1024       # 150 MB compressed upload cap
MAX_SINGLE_FILE_BYTES = 25 * 1024 * 1024    # 25 MB per extracted file
MAX_TOTAL_UNCOMPRESSED_BYTES = 400 * 1024 * 1024  # 400 MB total uncompressed
MAX_FILE_COUNT = 2500
MAX_COMPRESSION_RATIO = 120.0               # Defends against zip bombs


class UnsafeArchiveError(ValueError):
    """Raised when an uploaded archive fails safety or integrity checks."""


@dataclass
class ExtractedFileEntry:
    source_path: str     # Normalized POSIX relative path inside archive
    filename: str
    ext: str
    local_path: Path
    size_bytes: int
    sha256: str


def _is_ignored_entry(rel_posix: str) -> bool:
    parts = rel_posix.split("/")
    if any(p in ("__MACOSX", ".git", "node_modules") for p in parts):
        return True
    name = parts[-1]
    if name.startswith("._") or name in (".DS_Store", "Thumbs.db"):
        return True
    return False


def _sanitize_member_path(raw_name: str) -> str:
    normalized = raw_name.replace("\\", "/")
    if normalized.startswith("/") or (len(normalized) >= 2 and normalized[1] == ":"):
        raise UnsafeArchiveError(f"Blocked absolute path inside archive: '{raw_name}'.")
    parts = [p for p in normalized.split("/") if p not in ("", ".")]
    if any(p == ".." for p in parts):
        raise UnsafeArchiveError(f"Blocked path traversal inside archive: '{raw_name}'.")
    return "/".join(parts)


def compute_sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def safe_extract_zip(archive_path: Path, dest_dir: Path) -> tuple[list[ExtractedFileEntry], list[str]]:
    """Safely extract supported documents from a ZIP file.

    Returns (extracted_files, skipped_paths).
    Raises UnsafeArchiveError on corrupted archives, bombs, or path traversal.
    """
    if not archive_path.exists():
        raise UnsafeArchiveError("Archive file not found.")
    archive_size = archive_path.stat().st_size
    if archive_size > MAX_ARCHIVE_BYTES:
        raise UnsafeArchiveError(
            f"Archive exceeds maximum allowed size ({MAX_ARCHIVE_BYTES // (1024 * 1024)} MB)."
        )

    if not zipfile.is_zipfile(archive_path):
        raise UnsafeArchiveError("Uploaded file is not a valid ZIP archive.")

    dest_dir.mkdir(parents=True, exist_ok=True)
    dest_resolved = dest_dir.resolve()
    extracted: list[ExtractedFileEntry] = []
    skipped: list[str] = []
    total_uncompressed = 0

    try:
        with zipfile.ZipFile(archive_path, "r") as zf:
            infos = zf.infolist()
            if len(infos) > MAX_FILE_COUNT:
                raise UnsafeArchiveError(
                    f"Archive contains too many entries ({len(infos)} > {MAX_FILE_COUNT})."
                )

            for info in infos:
                if info.is_dir():
                    continue
                rel_path = _sanitize_member_path(info.filename)
                if not rel_path or _is_ignored_entry(rel_path):
                    continue

                # Guard against symlink entries inside zip
                unix_mode = (info.external_attr >> 16) & 0o170000
                if unix_mode == 0o120000:
                    raise UnsafeArchiveError(f"Blocked symbolic link inside archive: '{rel_path}'.")

                ext = Path(rel_path).suffix.lower()
                if ext not in SUPPORTED_EXTENSIONS:
                    skipped.append(rel_path)
                    continue

                if info.file_size > MAX_SINGLE_FILE_BYTES:
                    raise UnsafeArchiveError(
                        f"File '{rel_path}' exceeds single-file cap ({MAX_SINGLE_FILE_BYTES // (1024 * 1024)} MB)."
                    )
                if info.compress_size > 0:
                    ratio = info.file_size / info.compress_size
                    if ratio > MAX_COMPRESSION_RATIO and info.file_size > 1024 * 1024:
                        raise UnsafeArchiveError(
                            f"Blocked suspicious compression ratio ({ratio:.1f}:1) in '{rel_path}'."
                        )

                total_uncompressed += info.file_size
                if total_uncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES:
                    raise UnsafeArchiveError("Archive exceeds maximum uncompressed size limit.")

                target_path = (dest_dir / Path(*rel_path.split("/"))).resolve()
                if os.path.commonpath([str(dest_resolved), str(target_path)]) != str(dest_resolved):
                    raise UnsafeArchiveError(f"Blocked escaped path inside archive: '{rel_path}'.")

                target_path.parent.mkdir(parents=True, exist_ok=True)
                hasher = hashlib.sha256()
                written = 0
                with zf.open(info, "r") as src, open(target_path, "wb") as out:
                    while True:
                        chunk = src.read(65536)
                        if not chunk:
                            break
                        written += len(chunk)
                        if written > MAX_SINGLE_FILE_BYTES:
                            raise UnsafeArchiveError(
                                f"Decompressed stream for '{rel_path}' exceeded size limit."
                            )
                        hasher.update(chunk)
                        out.write(chunk)

                extracted.append(
                    ExtractedFileEntry(
                        source_path=rel_path,
                        filename=Path(rel_path).name,
                        ext=ext,
                        local_path=target_path,
                        size_bytes=written,
                        sha256=hasher.hexdigest(),
                    )
                )
    except zipfile.BadZipFile as exc:
        raise UnsafeArchiveError("Corrupted or unreadable ZIP archive.") from exc

    return extracted, skipped
