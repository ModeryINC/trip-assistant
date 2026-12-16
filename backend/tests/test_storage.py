import json

import httpx2

from app.storage import SupabaseStorage


def make(handler: httpx2.MockTransport) -> SupabaseStorage:
    return SupabaseStorage("https://abc.supabase.co", "service-key", "photos", transport=handler)


def test_put_uploads_with_service_key_and_content_type() -> None:
    seen: list[httpx2.Request] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        return httpx2.Response(200, json={"Key": "photos/u/t/p.jpg"})

    make(httpx2.MockTransport(handler)).put("u/t/p.jpg", b"data", "image/jpeg")

    (request,) = seen
    assert request.method == "POST"
    assert str(request.url) == "https://abc.supabase.co/storage/v1/object/photos/u/t/p.jpg"
    assert request.headers["authorization"] == "Bearer service-key"
    assert request.headers["content-type"] == "image/jpeg"
    assert request.content == b"data"


def test_signed_url_is_absolute() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        assert json.loads(request.content) == {"expiresIn": 3600}
        return httpx2.Response(200, json={"signedURL": "/object/sign/photos/u/p.jpg?token=t"})

    url = make(httpx2.MockTransport(handler)).signed_url("u/p.jpg", 3600)

    assert url == "https://abc.supabase.co/storage/v1/object/sign/photos/u/p.jpg?token=t"


def test_delete_removes_paths_in_one_request() -> None:
    def handler(request: httpx2.Request) -> httpx2.Response:
        assert request.method == "DELETE"
        assert json.loads(request.content) == {"prefixes": ["a.jpg", "b.jpg"]}
        return httpx2.Response(200, json=[])

    make(httpx2.MockTransport(handler)).delete(["a.jpg", "b.jpg"])
