"""Tests for the FastAPI worker /health endpoint."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_returns_ok() -> None:
    response = client.get("/health")
    assert response.status_code == 200

    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "reel-hook-worker"
    assert isinstance(payload["timestamp"], str)
    assert isinstance(payload["ffmpeg_on_path"], bool)
    assert isinstance(payload["database_configured"], bool)
