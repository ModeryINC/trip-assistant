import logging

from fastapi import HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Entry, Photo
from app.storage import PhotoStorage

log = logging.getLogger(__name__)

# Recognised by their first bytes, never by the client's declared type alone.
SIGNATURES: dict[str, tuple[bytes, ...]] = {
    "image/jpeg": (b"\xff\xd8\xff",),
    "image/png": (b"\x89PNG\r\n\x1a\n",),
    "image/webp": (b"RIFF",),
    "image/avif": (b"\x00\x00\x00",),
}
EXTENSIONS = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif"}
MAX_BYTES = 10 * 1024 * 1024
URL_SECONDS = 3600


def is_supported_image(data: bytes, content_type: str) -> bool:
    signatures = SIGNATURES.get(content_type)
    if not signatures or not data.startswith(signatures):
        return False
    if content_type == "image/webp":
        return data[8:12] == b"WEBP"
    if content_type == "image/avif":
        return data[4:12] in (b"ftypavif", b"ftypavis")
    return True


def require_storage(request: Request) -> PhotoStorage:
    storage: PhotoStorage | None = request.app.state.storage
    if storage is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "storage_unavailable")
    return storage


def remove_files(storage: PhotoStorage | None, paths: list[str]) -> None:
    """Best effort after the rows are gone: an orphaned file is safer than a lost entry."""
    if storage is None or not paths:
        return
    try:
        storage.delete(paths)
    except Exception:
        log.exception("Could not delete %d photo file(s) from storage", len(paths))


def entry_photo_paths(db: Session, entries: list[Entry]) -> list[str]:
    """Storage paths to delete once these entries are gone (rows cascade, files do not)."""
    ids = [entry.id for entry in entries]
    return (
        list(db.scalars(select(Photo.storage_path).where(Photo.entry_id.in_(ids)))) if ids else []
    )
