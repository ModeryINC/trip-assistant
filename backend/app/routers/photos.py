import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import BaseModel
from sqlalchemy import select

from app.deps import CurrentUser, DbSession
from app.models import Photo
from app.services.photos import (
    EXTENSIONS,
    MAX_BYTES,
    URL_SECONDS,
    is_supported_image,
    remove_files,
    require_storage,
)
from app.services.trips import not_found, owned_entry
from app.storage import PhotoStorage

router = APIRouter(tags=["photos"])
Storage = Annotated[PhotoStorage, Depends(require_storage)]


class PhotoOut(BaseModel):
    id: uuid.UUID
    entry_id: uuid.UUID
    content_type: str
    size_bytes: int
    width: int | None
    height: int | None
    url: str


def _out(photo: Photo, storage: PhotoStorage) -> PhotoOut:
    return PhotoOut(
        id=photo.id,
        entry_id=photo.entry_id,
        content_type=photo.content_type,
        size_bytes=photo.size_bytes,
        width=photo.width,
        height=photo.height,
        url=storage.signed_url(photo.storage_path, URL_SECONDS),
    )


@router.post("/entries/{entry_id}/photos", status_code=status.HTTP_201_CREATED)
def upload_photo(  # sync: storage and the database block, so a worker thread
    entry_id: uuid.UUID,
    file: Annotated[UploadFile, File()],
    user: CurrentUser,
    db: DbSession,
    storage: Storage,
    width: Annotated[int | None, Form(ge=1, le=20_000)] = None,
    height: Annotated[int | None, Form(ge=1, le=20_000)] = None,
) -> PhotoOut:
    entry = owned_entry(db, user, entry_id)
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "file_too_large")
    content_type = file.content_type or ""
    if not is_supported_image(data, content_type):
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "unsupported_image")

    photo = Photo(
        id=uuid.uuid4(),
        entry_id=entry.id,
        content_type=content_type,
        size_bytes=len(data),
        width=width,
        height=height,
    )
    photo.storage_path = f"{user.id}/{entry.trip_id}/{photo.id}.{EXTENSIONS[content_type]}"
    storage.put(photo.storage_path, data, content_type)
    db.add(photo)
    db.commit()
    return _out(photo, storage)


@router.get("/entries/{entry_id}/photos")
def list_photos(
    entry_id: uuid.UUID, user: CurrentUser, db: DbSession, storage: Storage
) -> list[PhotoOut]:
    entry = owned_entry(db, user, entry_id)
    photos = db.scalars(select(Photo).where(Photo.entry_id == entry.id).order_by(Photo.created_at))
    return [_out(photo, storage) for photo in photos]


@router.delete("/photos/{photo_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_photo(photo_id: uuid.UUID, user: CurrentUser, db: DbSession, storage: Storage) -> None:
    photo = db.get(Photo, photo_id)
    if photo is None:
        raise not_found()
    owned_entry(db, user, photo.entry_id)
    db.delete(photo)
    db.commit()
    remove_files(storage, [photo.storage_path])
