"""Strict Pydantic schemas for Phase 2 upload analysis and permalink ingestion."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, get_args
from urllib.parse import urlparse

from pydantic import AnyHttpUrl, BaseModel, Field, field_validator

HookType = Literal[
    "Curiosity Gap",
    "Result / Proof First",
    "Contrarian Claim",
    "Direct Question",
    "Numbered List / Framework",
    "Pain Point Callout",
    "Mistake / Warning",
    "Pattern Interrupt",
    "Story / Micro-Drama",
]

ALLOWED_HOOK_TYPES: tuple[str, ...] = get_args(HookType)


class HookClassificationPayload(BaseModel):
    """Schema requested directly from the LLM provider (strict JSON)."""

    hook_type: HookType
    language: str = Field(min_length=1, max_length=32)
    hook_text: str = Field(max_length=500)
    why_it_works: str = Field(min_length=1, max_length=400)
    confidence: float = Field(ge=0.0, le=1.0)


class HookClassification(HookClassificationPayload):
    """Persisted/returned classification enriched with prompt version."""

    prompt_version: str = Field(min_length=1, max_length=32)


class AnalyzeResponse(BaseModel):
    """Response from POST /analyze after immediate temp-video purge."""

    request_id: str
    source_type: Literal["upload"] = "upload"
    raw_video_purged: Literal[True] = True
    duration_ms: int = Field(ge=0)
    clip_duration_sec: float | None = Field(default=None, ge=0.0)
    detected_language: str | None = None
    transcript: str
    ocr_text: str
    frames_extracted: int = Field(ge=0)
    classification: HookClassification


class PermalinkMetrics(BaseModel):
    """Optional Instagram Reel performance metrics (all fields nullable)."""

    views: int | None = Field(default=None, ge=0)
    reach: int | None = Field(default=None, ge=0)
    likes: int | None = Field(default=None, ge=0)
    comments: int | None = Field(default=None, ge=0)
    saves: int | None = Field(default=None, ge=0)
    shares: int | None = Field(default=None, ge=0)
    avg_watch_time: float | None = Field(default=None, ge=0.0)
    skip_rate: float | None = Field(default=None, ge=0.0, le=1.0)


class PermalinkRequest(BaseModel):
    """Request body for POST /permalink (no downloading allowed)."""

    permalink: AnyHttpUrl
    caption: str = Field(default="", max_length=4000)
    hook_transcript: str = Field(min_length=1, max_length=2000)
    author_handle: str | None = Field(default=None, max_length=120)
    posted_at: datetime | None = None
    metrics: PermalinkMetrics = Field(default_factory=PermalinkMetrics)
    workspace_id: str | None = None
    classify: bool = False

    @field_validator("permalink")
    @classmethod
    def validate_instagram_reel_url(cls, value: AnyHttpUrl) -> AnyHttpUrl:
        parsed = urlparse(str(value))
        host = (parsed.hostname or "").lower()
        allowed_hosts = {"instagram.com", "www.instagram.com", "m.instagram.com", "instagr.am"}
        if host not in allowed_hosts:
            raise ValueError("Permalink must point to instagram.com or instagr.am.")
        path_parts = [part for part in parsed.path.split("/") if part]
        if not path_parts or path_parts[0] not in {"reel", "reels", "p"} or len(path_parts) < 2:
            raise ValueError("Permalink path must reference an Instagram Reel or Post.")
        return value


class PermalinkResponse(BaseModel):
    """Response from POST /permalink."""

    request_id: str
    source_type: Literal["permalink"] = "permalink"
    downloaded_media: Literal[False] = False
    permalink: str
    caption: str
    hook_transcript: str
    author_handle: str | None
    posted_at: datetime | None
    metrics: PermalinkMetrics
    classification: HookClassification | None = None
    persisted: bool
