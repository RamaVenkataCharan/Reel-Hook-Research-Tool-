"""Privacy-preserving structured logging for the worker.

Strictly enforces that transcripts, captions, OCR text, URLs, and secrets are
never emitted into log records—only request IDs, durations, sizes, counts, and
exception class names.
"""

from __future__ import annotations

import json
import logging
from typing import Any

ALLOWED_TELEMETRY_KEYS = frozenset(
    {
        "request_id",
        "endpoint",
        "duration_ms",
        "size_bytes",
        "clip_duration_sec",
        "frames_extracted",
        "detected_language",
        "hook_type",
        "confidence",
        "prompt_version",
        "source_type",
        "persisted",
        "status_code",
        "error_type",
        "stage",
        "attempt",
    }
)


def get_safe_logger(name: str = "reel_hook_worker") -> logging.Logger:
    """Return a worker logger configured at INFO level."""
    logger = logging.getLogger(name)
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
        logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    return logger


def log_event(
    logger: logging.Logger,
    event: str,
    *,
    level: int = logging.INFO,
    **fields: Any,
) -> None:
    """Log an event with strictly allowlisted non-sensitive telemetry fields."""
    safe_payload: dict[str, Any] = {"event": event}
    for key, value in fields.items():
        if key in ALLOWED_TELEMETRY_KEYS:
            safe_payload[key] = value
    logger.log(level, json.dumps(safe_payload, sort_keys=True))
