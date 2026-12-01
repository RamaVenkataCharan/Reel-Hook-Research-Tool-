"""Offline tests for /analyze media extraction, OCR, size/type limits, and temp purge."""

from __future__ import annotations

import io
import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont

from app.config import Settings, get_settings
from app.main import app, get_classifier, get_transcriber
from app.media import TranscriptResult, analyze_uploaded_video, run_ocr_on_frames
from app.schemas import HookClassification


def _ffmpeg_available() -> bool:
    return shutil.which("ffmpeg") is not None and shutil.which("ffprobe") is not None


def _tesseract_available() -> bool:
    return shutil.which("tesseract") is not None


def _make_synthetic_clip(
    output_path: Path,
    *,
    duration_sec: float = 4.0,
    with_audio: bool = True,
    text_overlay: str | None = None,
) -> Path:
    ffmpeg = shutil.which("ffmpeg")
    assert ffmpeg is not None
    cmd = [
        ffmpeg,
        "-y",
        "-f",
        "lavfi",
        "-i",
        f"color=c=black:s=640x360:d={duration_sec}",
    ]
    if with_audio:
        cmd.extend(["-f", "lavfi", "-i", f"sine=frequency=440:duration={duration_sec}"])
    if text_overlay:
        safe_text = text_overlay.replace(":", "\\:")
        cmd.extend(
            [
                "-vf",
                f"drawtext=text='{safe_text}':fontcolor=white:fontsize=36:x=(w-text_w)/2:y=(h-text_h)/2",
            ]
        )
    cmd.extend(["-c:v", "libx264", "-pix_fmt", "yuv420p"])
    if with_audio:
        cmd.extend(["-c:a", "aac", "-shortest"])
    cmd.append(str(output_path))
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0 and text_overlay:
        # Fallback without drawtext if an ffmpeg build omits libfreetype
        fallback_cmd = [
            ffmpeg,
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"color=c=black:s=640x360:d={duration_sec}",
        ]
        if with_audio:
            fallback_cmd.extend(
                ["-f", "lavfi", "-i", f"sine=frequency=440:duration={duration_sec}"]
            )
        fallback_cmd.extend(["-c:v", "libx264", "-pix_fmt", "yuv420p"])
        if with_audio:
            fallback_cmd.extend(["-c:a", "aac", "-shortest"])
        fallback_cmd.append(str(output_path))
        proc = subprocess.run(fallback_cmd, capture_output=True, text=True, check=True)
    else:
        assert proc.returncode == 0, proc.stderr
    return output_path


class _StubTranscriber:
    def __init__(self, text: str = "Stop doing this right now", lang: str = "en") -> None:
        self.text = text
        self.lang = lang
        self.saw_audio_file: bool | None = None

    def transcribe(self, audio_path: Path | None) -> TranscriptResult:
        self.saw_audio_file = audio_path is not None and audio_path.is_file()
        if audio_path is None:
            return TranscriptResult(text="", language=None)
        return TranscriptResult(text=self.text, language=self.lang)


class _ExplodingTranscriber:
    def transcribe(self, audio_path: Path | None) -> TranscriptResult:
        raise RuntimeError("simulated transcriber failure")


class _StubClassifier:
    def classify(self, *, transcript: str, ocr_text: str, caption: str) -> HookClassification:
        return HookClassification(
            hook_type="Mistake / Warning",
            language="en",
            hook_text=transcript or ocr_text or "Visual hook",
            why_it_works="Opens with an immediate warning that stops the scroll.",
            confidence=0.85,
            prompt_version="v2.0",
        )


def _settings(*, max_upload_mb: int = 10, max_duration_sec: float = 60.0) -> Settings:
    return Settings(
        gemini_api_key="dummy-key",
        gemini_model="gemini-3.5-flash-lite",
        worker_shared_secret="test-secret-123",
        database_url=None,
        whisper_model_size="small",
        tessdata_prefix=os.getenv("TESSDATA_PREFIX"),
        max_upload_mb=max_upload_mb,
        max_duration_sec=max_duration_sec,
    )


def test_analyze_rejects_oversized_upload(tmp_path: Path) -> None:
    settings = _settings(max_upload_mb=0)  # 0 MB limit triggers immediately
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_transcriber] = _StubTranscriber
    app.dependency_overrides[get_classifier] = _StubClassifier
    try:
        client = TestClient(app)
        res = client.post(
            "/analyze",
            headers={"X-Worker-Secret": "test-secret-123"},
            files={"file": ("big.mp4", b"x" * 1024, "video/mp4")},
        )
        assert res.status_code == 413
    finally:
        app.dependency_overrides.clear()


@pytest.mark.skipif(not _ffmpeg_available(), reason="ffmpeg/ffprobe not on PATH")
def test_analyze_rejects_corrupt_video_and_cleans_temp(tmp_path: Path) -> None:
    scratch_root = tmp_path / "scratch"
    scratch_root.mkdir()
    settings = _settings()

    with pytest.raises(ValueError):
        analyze_uploaded_video(
            io.BytesIO(b"not a real mp4 file"),
            filename="corrupt.mp4",
            settings=settings,
            transcriber=_StubTranscriber(),
            scratch_base_dir=scratch_root,
        )

    assert list(scratch_root.rglob("*")) == []


@pytest.mark.skipif(
    not (_ffmpeg_available() and _tesseract_available()),
    reason="ffmpeg/ffprobe/tesseract not on PATH",
)
def test_analyze_purges_temp_files_on_success_and_error(tmp_path: Path) -> None:
    clip_path = _make_synthetic_clip(
        tmp_path / "synthetic_with_audio.mp4",
        duration_sec=4.0,
        with_audio=True,
        text_overlay="WHY MOST REELS FAIL",
    )
    scratch_root = tmp_path / "scratch"
    scratch_root.mkdir()
    settings = _settings()
    transcriber = _StubTranscriber()

    with clip_path.open("rb") as fh:
        output = analyze_uploaded_video(
            fh,
            filename="synthetic_with_audio.mp4",
            settings=settings,
            transcriber=transcriber,
            scratch_base_dir=scratch_root,
        )

    assert transcriber.saw_audio_file is True
    assert output.frames_extracted == 3
    assert output.clip_duration_sec is not None and output.clip_duration_sec >= 3.5
    assert list(scratch_root.rglob("*")) == []

    # Now verify temp purge when an unexpected error happens mid-pipeline
    with clip_path.open("rb") as fh:
        with pytest.raises(RuntimeError, match="simulated transcriber failure"):
            analyze_uploaded_video(
                fh,
                filename="synthetic_with_audio.mp4",
                settings=settings,
                transcriber=_ExplodingTranscriber(),
                scratch_base_dir=scratch_root,
            )

    assert list(scratch_root.rglob("*")) == []


@pytest.mark.skipif(
    not (_ffmpeg_available() and _tesseract_available()),
    reason="ffmpeg/ffprobe/tesseract not on PATH",
)
def test_analyze_endpoint_handles_short_silent_clip_without_persisting_video(
    tmp_path: Path,
) -> None:
    silent_clip = _make_synthetic_clip(
        tmp_path / "short_silent.mp4",
        duration_sec=0.8,
        with_audio=False,
        text_overlay="SILENT HOOK TEST",
    )
    settings = _settings()
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_transcriber] = _StubTranscriber
    app.dependency_overrides[get_classifier] = _StubClassifier

    try:
        client = TestClient(app)
        with silent_clip.open("rb") as fh:
            res = client.post(
                "/analyze",
                headers={"X-Worker-Secret": "test-secret-123"},
                data={"caption": "Silent clip test caption"},
                files={"file": ("short_silent.mp4", fh, "video/mp4")},
            )
        assert res.status_code == 200
        body = res.json()
        assert body["raw_video_purged"] is True
        assert body["source_type"] == "upload"
        assert body["transcript"] == ""
        assert body["frames_extracted"] == 1
        assert body["classification"]["hook_type"] == "Mistake / Warning"
        assert json.loads(json.dumps(body))["classification"]["prompt_version"] == "v2.0"
    finally:
        app.dependency_overrides.clear()


@pytest.mark.skipif(not _tesseract_available(), reason="tesseract not on PATH")
def test_ocr_reads_and_deduplicates_frames_using_tessdata_prefix(tmp_path: Path) -> None:
    frame_a = tmp_path / "frame_a.png"
    frame_b = tmp_path / "frame_b.png"
    img = Image.new("RGB", (600, 180), color="white")
    draw = ImageDraw.Draw(img)
    font = ImageFont.load_default(size=44)
    draw.text((30, 60), "STOP SCROLLING", fill="black", font=font)
    img.save(frame_a)
    img.save(frame_b)

    ocr_text = run_ocr_on_frames([frame_a, frame_b], _settings())
    lines = [line for line in ocr_text.splitlines() if line.strip()]
    assert len(lines) == 1
    assert "STOP" in lines[0].upper()
    assert "SCROLLING" in lines[0].upper()
