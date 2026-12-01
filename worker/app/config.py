"""Environment-driven configuration for the FastAPI worker."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[2]


def _load_env_if_present() -> None:
    """Load root .env without overwriting explicit process environment variables."""
    env_file = REPO_ROOT / ".env"
    if env_file.is_file():
        load_dotenv(env_file, override=False)


@dataclass(frozen=True, repr=False)
class Settings:
    """Immutable worker settings resolved from environment variables.

    `repr=False` prevents secrets from appearing in tracebacks or debug dumps.
    """

    gemini_api_key: str | None
    gemini_model: str
    worker_shared_secret: str | None
    database_url: str | None
    whisper_model_size: str
    tessdata_prefix: str | None
    max_upload_mb: int
    max_duration_sec: float
    hook_clip_window_sec: float = 5.0
    keyframe_timestamps_sec: tuple[float, ...] = (0.0, 1.5, 3.0)
    ocr_languages: str = "eng+hin+tel"
    prompt_version: str = "v2.0"

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


def get_settings() -> Settings:
    """Read current settings from environment variables."""
    _load_env_if_present()
    return Settings(
        gemini_api_key=os.getenv("GEMINI_API_KEY") or None,
        gemini_model=os.getenv("GEMINI_MODEL") or "gemini-3.5-flash-lite",
        worker_shared_secret=os.getenv("WORKER_SHARED_SECRET") or None,
        database_url=os.getenv("DATABASE_URL") or None,
        whisper_model_size=os.getenv("WHISPER_MODEL_SIZE") or "small",
        tessdata_prefix=os.getenv("TESSDATA_PREFIX") or None,
        max_upload_mb=int(os.getenv("MAX_UPLOAD_MB") or "100"),
        max_duration_sec=float(os.getenv("MAX_DURATION_SEC") or "180"),
    )
