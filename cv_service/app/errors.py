"""Error taxonomy matching SUPPLY SARTHI Blueprint §15.4 & AGENTS.md §3.14.

User-facing messages never leak tokens, secrets, or upstream SQL details.
"""

from typing import Literal

ErrorKind = Literal["validation", "auth", "permission", "database", "network", "external"]


class CvServiceError(Exception):
    """Typed, user-safe service error returned as JSON by FastAPI."""

    def __init__(self, kind: ErrorKind, message: str, status_code: int) -> None:
        super().__init__(message)
        self.kind = kind
        self.message = message
        self.status_code = status_code

    def to_response_body(self) -> dict[str, dict[str, str]]:
        """Return the safe JSON error envelope."""
        return {
            "error": {
                "kind": self.kind,
                "message": self.message,
            }
        }
