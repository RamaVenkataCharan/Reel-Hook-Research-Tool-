"""Shared-secret authentication dependency for protected worker endpoints."""

from __future__ import annotations

import hmac

from fastapi import Depends, Header, HTTPException, status

from app.config import Settings, get_settings


def verify_worker_secret(
    x_worker_secret: str | None = Header(default=None, alias="X-Worker-Secret"),
    settings: Settings = Depends(get_settings),
) -> None:
    """Verify the shared secret header between the Next.js app and FastAPI worker."""
    expected = settings.worker_shared_secret
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Worker authentication secret is not configured.",
        )
    if not x_worker_secret or not hmac.compare_digest(x_worker_secret, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid X-Worker-Secret header.",
        )
