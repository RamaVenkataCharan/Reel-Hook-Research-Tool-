"""Tests for shared-secret auth and privacy-preserving logging."""

from __future__ import annotations

import logging

from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import app, get_classifier, get_permalink_store, get_transcriber
from app.media import TranscriptResult
from app.schemas import HookClassification
from app.store import NoopPermalinkStore


class _DummyTranscriber:
    def transcribe(self, audio_path) -> TranscriptResult:
        return TranscriptResult(text="SECRET_TRANSCRIPT_SHOULD_NOT_LOG", language="en")


class _DummyClassifier:
    def classify(
        self,
        *,
        transcript: str,
        ocr_text: str,
        caption: str,
    ) -> HookClassification:
        return HookClassification(
            hook_type="Curiosity Gap",
            language="en",
            hook_text="SECRET_HOOK_TEXT",
            why_it_works="Creates an open curiosity loop in the first two seconds.",
            confidence=0.88,
            prompt_version="v2.0",
        )


def _test_settings(*, secret: str | None) -> Settings:
    return Settings(
        gemini_api_key="SUPER_SECRET_GEMINI_KEY_VALUE",
        gemini_model="gemini-3.5-flash-lite",
        worker_shared_secret=secret,
        database_url=None,
        whisper_model_size="small",
        tessdata_prefix=None,
        max_upload_mb=10,
        max_duration_sec=60.0,
    )


def test_permalink_requires_configured_secret() -> None:
    app.dependency_overrides[get_settings] = lambda: _test_settings(secret=None)
    app.dependency_overrides[get_permalink_store] = NoopPermalinkStore
    try:
        client = TestClient(app)
        res = client.post(
            "/permalink",
            json={
                "permalink": "https://www.instagram.com/reel/ABC123/",
                "hook_transcript": "Wait till the end",
            },
        )
        assert res.status_code == 503
    finally:
        app.dependency_overrides.clear()


def test_permalink_rejects_missing_and_wrong_secret() -> None:
    settings = _test_settings(secret="top-secret-token")
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_permalink_store] = NoopPermalinkStore
    try:
        client = TestClient(app)
        payload = {
            "permalink": "https://www.instagram.com/reel/ABC123/",
            "hook_transcript": "Wait till the end",
        }
        missing = client.post("/permalink", json=payload)
        assert missing.status_code == 401

        wrong = client.post(
            "/permalink",
            json=payload,
            headers={"X-Worker-Secret": "wrong-token"},
        )
        assert wrong.status_code == 401
    finally:
        app.dependency_overrides.clear()


def test_logs_never_contain_transcripts_captions_ocr_or_keys(caplog) -> None:
    from app.config import get_settings

    secret_val = "WORKER_SECRET_XYZ_999"
    settings = _test_settings(secret=secret_val)
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_transcriber] = _DummyTranscriber
    app.dependency_overrides[get_classifier] = _DummyClassifier
    app.dependency_overrides[get_permalink_store] = NoopPermalinkStore

    caplog.set_level(logging.INFO, logger="reel_hook_worker")
    caplog.clear()

    try:
        client = TestClient(app)
        res = client.post(
            "/permalink",
            headers={"X-Worker-Secret": secret_val},
            json={
                "permalink": "https://www.instagram.com/reel/SENSITIVE99/",
                "caption": "PRIVATE_CAPTION_DO_NOT_LOG",
                "hook_transcript": "PRIVATE_TRANSCRIPT_DO_NOT_LOG",
                "classify": True,
            },
        )
        assert res.status_code == 200
    finally:
        app.dependency_overrides.clear()

    combined_logs = "\n".join(record.getMessage() for record in caplog.records)
    assert "PRIVATE_CAPTION_DO_NOT_LOG" not in combined_logs
    assert "PRIVATE_TRANSCRIPT_DO_NOT_LOG" not in combined_logs
    assert "SUPER_SECRET_GEMINI_KEY_VALUE" not in combined_logs
    assert secret_val not in combined_logs
    assert "SENSITIVE99" not in combined_logs
    assert "permalink_ingested" in combined_logs
