"""Bearer JWT extraction helpers for authenticated interactive capture routes.

Interactive requests always forward the caller's own Supabase JWT so PostgreSQL
Row Level Security (RLS) remains the single authority for org/role permissions.
Never log raw tokens.
"""

from typing import Annotated
from uuid import UUID

from fastapi import Header
from pydantic import BaseModel, Field

from app.errors import CvServiceError


class MembershipSummary(BaseModel, frozen=True):
    """Minimal active membership view returned for the authenticated caller."""

    organization_id: UUID
    role: str
    status: str


class CallerIdentity(BaseModel, frozen=True):
    """Authenticated user identity resolved via Supabase Auth + RLS queries."""

    auth_user_id: str
    email: str | None = None
    profile_id: str | None = None
    memberships: list[MembershipSummary] = Field(default_factory=list)


def extract_bearer_token(authorization: str | None) -> str:
    """Validate and extract the raw JWT from an Authorization header."""
    if authorization is None:
        raise CvServiceError("auth", "Authentication required.", status_code=401)

    parts = authorization.strip().split()
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1]:
        raise CvServiceError("auth", "Invalid authorization header format.", status_code=401)

    return parts[1]


def get_bearer_token(
    authorization: Annotated[str | None, Header(alias="Authorization")] = None,
) -> str:
    """FastAPI dependency returning the validated caller Bearer token."""
    return extract_bearer_token(authorization)
