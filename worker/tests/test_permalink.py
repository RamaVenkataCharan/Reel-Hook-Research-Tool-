"""Offline tests for POST /permalink validation, no-download rule, and SQL mapping."""

from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import app, get_permalink_store
from app.schemas import HookClassification, PermalinkRequest
from app.store import PostgresPermalinkStore


class _MemoryPermalinkStore:
    def __init__(self) -> None:
        self.saved: list[tuple[PermalinkRequest, HookClassification | None]] = []

    def save_permalink(
        self,
        req: PermalinkRequest,
        classification: HookClassification | None,
    ) -> bool:
        self.saved.append((req, classification))
        return True


def _settings() -> Settings:
    return Settings(
        gemini_api_key=None,
        gemini_model="gemini-3.5-flash-lite",
        worker_shared_secret="secret-permalink-token",
        database_url=None,
        whisper_model_size="small",
        tessdata_prefix=None,
        max_upload_mb=10,
        max_duration_sec=60.0,
    )


def test_permalink_rejects_non_instagram_or_non_reel_urls() -> None:
    app.dependency_overrides[get_settings] = _settings
    app.dependency_overrides[get_permalink_store] = _MemoryPermalinkStore
    try:
        client = TestClient(app)
        headers = {"X-Worker-Secret": "secret-permalink-token"}

        bad_host = client.post(
            "/permalink",
            headers=headers,
            json={
                "permalink": "https://example.com/reel/123/",
                "hook_transcript": "Test hook",
            },
        )
        assert bad_host.status_code == 422

        bad_path = client.post(
            "/permalink",
            headers=headers,
            json={
                "permalink": "https://www.instagram.com/explore/",
                "hook_transcript": "Test hook",
            },
        )
        assert bad_path.status_code == 422
    finally:
        app.dependency_overrides.clear()


def test_permalink_stores_metadata_without_downloading(monkeypatch) -> None:
    store = _MemoryPermalinkStore()
    app.dependency_overrides[get_settings] = _settings
    app.dependency_overrides[get_permalink_store] = lambda: store

    def _forbid_network(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("POST /permalink must never make external download calls")

    monkeypatch.setattr("urllib.request.urlopen", _forbid_network)

    try:
        client = TestClient(app)
        res = client.post(
            "/permalink",
            headers={"X-Worker-Secret": "secret-permalink-token"},
            json={
                "permalink": "https://www.instagram.com/reel/C9xTestReel/",
                "caption": "Hinglish creator hook breakdown",
                "hook_transcript": "Teen aisi galtiyan jo aapki reach khatam karti hain",
                "author_handle": "@creator_in",
                "metrics": {
                    "views": 48200,
                    "reach": 39100,
                    "avg_watch_time": 4.5,
                    "skip_rate": None,
                },
                "workspace_id": "11111111-1111-1111-1111-111111111111",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["source_type"] == "permalink"
        assert body["downloaded_media"] is False
        assert body["persisted"] is True
        assert body["metrics"]["skip_rate"] is None
        assert len(store.saved) == 1
    finally:
        app.dependency_overrides.clear()


def test_postgres_store_executes_parameterized_permalink_sql_without_live_db(monkeypatch) -> None:
    executed: list[tuple[str, tuple[Any, ...]]] = []

    class _FakeCursor:
        def execute(self, sql: str, params: tuple[Any, ...] = ()) -> None:
            executed.append((sql, params))

        def __enter__(self) -> _FakeCursor:
            return self

        def __exit__(self, *args: object) -> None:
            return None

    class _FakeConn:
        def cursor(self) -> _FakeCursor:
            return _FakeCursor()

        def commit(self) -> None:
            return None

        def __enter__(self) -> _FakeConn:
            return self

        def __exit__(self, *args: object) -> None:
            return None

    import psycopg

    monkeypatch.setattr(psycopg, "connect", lambda dsn: _FakeConn())

    repo = PostgresPermalinkStore("postgresql://fake:fake@localhost/fake")
    req = PermalinkRequest(
        permalink="https://www.instagram.com/reel/TestSQL/",
        caption="Test caption",
        hook_transcript="Manual hook line",
        workspace_id="11111111-1111-1111-1111-111111111111",
    )
    classification = HookClassification(
        hook_type="Direct Question",
        language="en",
        hook_text="Manual hook line",
        why_it_works="Asks a direct question immediately.",
        confidence=0.9,
        prompt_version="v2.0",
    )

    assert repo.save_permalink(req, classification) is True
    assert len(executed) == 2
    assert "INSERT INTO reels" in executed[0][0]
    assert "permalink" in executed[0][1]
    assert "INSERT INTO hooks" in executed[1][0]
