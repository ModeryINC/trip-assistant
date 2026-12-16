from typing import Protocol

import httpx2

from app.config import Settings


class PhotoStorage(Protocol):
    def put(self, path: str, data: bytes, content_type: str) -> None: ...
    def signed_url(self, path: str, expires_in: int) -> str: ...
    def delete(self, paths: list[str]) -> None: ...


class SupabaseStorage:
    """Supabase Storage REST API with the service key; the bucket stays private."""

    def __init__(
        self,
        url: str,
        service_key: str,
        bucket: str,
        *,
        transport: httpx2.BaseTransport | None = None,
    ) -> None:
        self.base = f"{url.rstrip('/')}/storage/v1"
        self.bucket = bucket
        self.client = httpx2.Client(
            headers={"Authorization": f"Bearer {service_key}", "apikey": service_key},
            timeout=30,
            transport=transport,
        )

    def put(self, path: str, data: bytes, content_type: str) -> None:
        response = self.client.post(
            f"{self.base}/object/{self.bucket}/{path}",
            content=data,
            headers={"Content-Type": content_type, "x-upsert": "false"},
        )
        response.raise_for_status()

    def signed_url(self, path: str, expires_in: int) -> str:
        response = self.client.post(
            f"{self.base}/object/sign/{self.bucket}/{path}", json={"expiresIn": expires_in}
        )
        response.raise_for_status()
        signed: str = response.json()["signedURL"]
        return f"{self.base}{signed}"

    def delete(self, paths: list[str]) -> None:
        if not paths:
            return
        response = self.client.request(
            "DELETE", f"{self.base}/object/{self.bucket}", json={"prefixes": paths}
        )
        response.raise_for_status()


def storage_from_settings(settings: Settings) -> PhotoStorage | None:
    if not (settings.supabase_url and settings.supabase_service_key):
        return None
    return SupabaseStorage(
        settings.supabase_url,
        settings.supabase_service_key.get_secret_value(),
        settings.supabase_bucket,
    )
