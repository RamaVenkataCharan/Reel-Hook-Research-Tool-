"""Permalink persistence abstraction aligned with Phase 1 PostgreSQL schema."""

from __future__ import annotations

import json
import uuid
from typing import Any, Protocol

from app.schemas import HookClassification, PermalinkRequest


class PermalinkStore(Protocol):
    """Repository boundary for storing permalink entries (`source_type = 'permalink'`)."""

    def save_permalink(
        self,
        req: PermalinkRequest,
        classification: HookClassification | None,
    ) -> bool: ...


class NoopPermalinkStore:
    """Fallback store when DATABASE_URL is not configured or DB persistence is deferred."""

    def save_permalink(
        self,
        req: PermalinkRequest,
        classification: HookClassification | None,
    ) -> bool:
        return False


class PostgresPermalinkStore:
    """PostgreSQL store writing derived permalink + hook metadata only (never video)."""

    def __init__(self, database_url: str) -> None:
        self.database_url = database_url

    def save_permalink(
        self,
        req: PermalinkRequest,
        classification: HookClassification | None,
    ) -> bool:
        if not req.workspace_id:
            return False

        import psycopg

        metrics_payload: dict[str, Any] = req.metrics.model_dump(exclude_none=True)
        reel_id = str(uuid.uuid4())

        with psycopg.connect(self.database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO reels (
                        id, workspace_id, source_type, permalink,
                        author_handle, caption, posted_at, metrics
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s::jsonb)
                    """,
                    (
                        reel_id,
                        req.workspace_id,
                        "permalink",
                        str(req.permalink),
                        req.author_handle,
                        req.caption,
                        req.posted_at,
                        json.dumps(metrics_payload),
                    ),
                )
                if classification is not None:
                    cur.execute(
                        """
                        INSERT INTO hooks (
                            id, reel_id, transcript, on_screen_text,
                            first_frame_description, hook_type, language,
                            confidence, prompt_version
                        )
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                        """,
                        (
                            str(uuid.uuid4()),
                            reel_id,
                            req.hook_transcript,
                            "",
                            "",
                            classification.hook_type,
                            classification.language,
                            classification.confidence,
                            classification.prompt_version,
                        ),
                    )
            conn.commit()
        return True
