"""FastAPI worker entrypoint for Phase 1 foundation."""

from __future__ import annotations

import os
import shutil
from datetime import UTC, datetime

from fastapi import FastAPI

app = FastAPI(
    title="Reel Hook Research Worker",
    version="0.1.0",
    description="Media extraction and AI hook-classification worker.",
)


@app.get("/health")
async def health() -> dict[str, object]:
    """Return service health and local dev environment readiness flags.

    Note: Do not expose `ffmpeg_on_path` or `database_configured` on a public
    deployment without authentication or removing those fields.
    """
    return {
        "status": "ok",
        "service": "reel-hook-worker",
        "timestamp": datetime.now(UTC).isoformat(),
        "ffmpeg_on_path": shutil.which("ffmpeg") is not None,
        "database_configured": bool(os.getenv("DATABASE_URL")),
    }
