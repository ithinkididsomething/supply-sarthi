"""Tests for Bearer JWT extraction and authenticated /v1/me route."""

import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.auth import extract_bearer_token
from app.config import Settings
from app.errors import CvServiceError
from app.main import create_app
from app.supabase_client import SupabaseClient


def test_extract_bearer_token_accepts_valid_header() -> None:
    assert extract_bearer_token("Bearer abc.def.ghi") == "abc.def.ghi"
    assert extract_bearer_token("  bearer   token-123  ") == "token-123"


@pytest.mark.parametrize(
    "header",
    [
        None,
        "",
        "   ",
        "Basic abc123",
        "Bearer",
        "Bearer   ",
        "Bearer tok1 tok2",
        "tok-without-scheme",
    ],
)
def test_extract_bearer_token_rejects_invalid_headers(header: str | None) -> None:
    with pytest.raises(CvServiceError) as exc_info:
        extract_bearer_token(header)

    assert exc_info.value.kind == "auth"
    assert exc_info.value.status_code == 401


def test_v1_me_requires_bearer_token() -> None:
    client = TestClient(create_app(Settings(_env_file=None)))

    response = client.get("/v1/me")

    assert response.status_code == 401
    assert response.json() == {"error": {"kind": "auth", "message": "Authentication required."}}


def test_v1_me_returns_caller_identity_and_memberships() -> None:
    org_id = "aaaaaaaa-0000-0000-0000-000000000001"
    user_id = "11111111-1111-1111-1111-111111111111"
    profile_id = "22222222-2222-2222-2222-222222222222"
    raw_token = "caller-sample-token-value"  # secretscan:allow fake test token

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("authorization") == f"Bearer {raw_token}"
        if request.url.path == "/auth/v1/user":
            return httpx.Response(200, json={"id": user_id, "email": "staff@alpha.local"})
        if request.url.path == "/rest/v1/profiles":
            return httpx.Response(200, json=[{"id": profile_id}])
        if request.url.path == "/rest/v1/memberships":
            return httpx.Response(
                200,
                json=[{"organization_id": org_id, "role": "inventory_staff", "status": "active"}],
            )
        return httpx.Response(404, json={})

    sb = SupabaseClient(
        "http://127.0.0.1:54321",
        "local-anon-placeholder",
        transport=httpx.MockTransport(handler),
    )
    client = TestClient(create_app(Settings(_env_file=None), supabase_client=sb))

    response = client.get("/v1/me", headers={"Authorization": f"Bearer {raw_token}"})

    assert response.status_code == 200
    body = response.json()
    assert body["auth_user_id"] == user_id
    assert body["profile_id"] == profile_id
    assert body["memberships"] == [
        {"organization_id": org_id, "role": "inventory_staff", "status": "active"}
    ]
    assert raw_token not in json.dumps(body)
