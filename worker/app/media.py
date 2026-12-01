"""FFmpeg extraction, faster-whisper transcription, and Tesseract OCR pipeline.

Rule: Uploaded raw video files live ONLY inside an isolated per-request
`tempfile.TemporaryDirectory()` and are deleted inside a `finally` block even
when an error occurs.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any, BinaryIO, Protocol

import pytesseract
from PIL import Image

from app.config import Settings


class MediaValidationError(ValueError):
    """Raised when an uploaded file is empty, malformed, or lacks a video stream."""


class MediaTooLargeError(ValueError):
    """Raised when an upload exceeds max file size or max duration."""


class MediaProcessingError(RuntimeError):
    """Raised when FFmpeg, Whisper, or OCR tooling fails unexpectedly."""


@dataclass(frozen=True)
class VideoProbeInfo:
    duration_sec: float | None
    has_video_stream: bool
    has_audio_stream: bool


@dataclass(frozen=True)
class TranscriptResult:
    text: str
    language: str | None


@dataclass(frozen=True)
class ExtractedMedia:
    audio_path: Path | None
    frame_paths: list[Path]
    probe: VideoProbeInfo


@dataclass(frozen=True)
class MediaAnalysisOutput:
    clip_duration_sec: float | None
    detected_language: str | None
    transcript: str
    ocr_text: str
    frames_extracted: int


class Transcriber(Protocol):
    """Swappable speech-to-text interface for testability and model changes."""

    def transcribe(self, audio_path: Path | None) -> TranscriptResult: ...


class FasterWhisperTranscriber:
    """Lazy-loading faster-whisper CPU transcriber with automatic language detection."""

    def __init__(self, model_size: str = "small", compute_type: str = "int8") -> None:
        self.model_size = model_size
        self.compute_type = compute_type
        self._model: Any = None

    def _get_model(self) -> Any:
        if self._model is None:
            from faster_whisper import WhisperModel

            self._model = WhisperModel(
                self.model_size,
                device="cpu",
                compute_type=self.compute_type,
            )
        return self._model

    def transcribe(self, audio_path: Path | None) -> TranscriptResult:
        if audio_path is None or not audio_path.is_file():
            return TranscriptResult(text="", language=None)

        model = self._get_model()
        segments, info = model.transcribe(str(audio_path), vad_filter=True)
        parts = [seg.text.strip() for seg in segments if seg.text and seg.text.strip()]
        language = getattr(info, "language", None)
        return TranscriptResult(text=" ".join(parts).strip(), language=language)


def resolve_binary(name: str) -> str:
    """Locate a required binary (`ffmpeg`, `ffprobe`, `tesseract`) on PATH."""
    found = shutil.which(name)
    if not found:
        raise MediaProcessingError(f"Required binary `{name}` is not available on PATH.")
    return found


def stream_upload_with_limit(
    src: BinaryIO,
    dest_path: Path,
    *,
    max_bytes: int,
    chunk_size: int = 1024 * 1024,
) -> int:
    """Write uploaded bytes to `dest_path`, rejecting inputs over `max_bytes`."""
    total = 0
    with dest_path.open("wb") as out:
        while True:
            chunk = src.read(chunk_size)
            if not chunk:
                break
            total += len(chunk)
            if total > max_bytes:
                raise MediaTooLargeError(
                    f"Upload exceeds maximum allowed size ({max_bytes} bytes)."
                )
            out.write(chunk)
    if total == 0:
        raise MediaValidationError("Uploaded video file is empty.")
    return total


def probe_video(video_path: Path, *, max_duration_sec: float) -> VideoProbeInfo:
    """Inspect container streams and duration using ffprobe."""
    ffprobe = resolve_binary("ffprobe")
    cmd = [
        ffprobe,
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(video_path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise MediaValidationError("Uploaded file could not be probed as a valid video.")

    try:
        payload = json.loads(proc.stdout or "{}")
    except json.JSONDecodeError as exc:
        raise MediaValidationError("ffprobe returned invalid metadata.") from exc

    streams = payload.get("streams") or []
    has_video = any(s.get("codec_type") == "video" for s in streams)
    has_audio = any(s.get("codec_type") == "audio" for s in streams)
    if not has_video:
        raise MediaValidationError("Uploaded file contains no video stream.")

    raw_duration = (payload.get("format") or {}).get("duration")
    duration_sec: float | None = None
    if raw_duration is not None:
        try:
            duration_sec = float(raw_duration)
        except (TypeError, ValueError):
            duration_sec = None

    if duration_sec is not None and duration_sec > max_duration_sec:
        raise MediaTooLargeError(
            f"Video duration {duration_sec:.1f}s exceeds limit of {max_duration_sec:.0f}s."
        )

    return VideoProbeInfo(
        duration_sec=duration_sec,
        has_video_stream=has_video,
        has_audio_stream=has_audio,
    )


def extract_audio_and_frames(
    video_path: Path,
    scratch_dir: Path,
    probe: VideoProbeInfo,
    settings: Settings,
) -> ExtractedMedia:
    """Extract first-5s mono WAV audio (if present) and opening keyframes."""
    ffmpeg = resolve_binary("ffmpeg")
    audio_path: Path | None = None

    if probe.has_audio_stream:
        candidate_audio = scratch_dir / "hook_audio.wav"
        audio_cmd = [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-i",
            str(video_path),
            "-t",
            str(settings.hook_clip_window_sec),
            "-vn",
            "-acodec",
            "pcm_s16le",
            "-ar",
            "16000",
            "-ac",
            "1",
            str(candidate_audio),
        ]
        proc = subprocess.run(audio_cmd, capture_output=True, text=True, check=False)
        if proc.returncode != 0:
            raise MediaProcessingError("FFmpeg audio extraction failed.")
        if candidate_audio.is_file() and candidate_audio.stat().st_size > 0:
            audio_path = candidate_audio

    frame_paths: list[Path] = []
    for idx, ts in enumerate(settings.keyframe_timestamps_sec):
        if probe.duration_sec is not None and ts > 0.0 and ts >= probe.duration_sec:
            continue
        frame_path = scratch_dir / f"frame_{idx}.jpg"
        frame_cmd = [
            ffmpeg,
            "-y",
            "-v",
            "error",
            "-ss",
            str(ts),
            "-i",
            str(video_path),
            "-frames:v",
            "1",
            "-q:v",
            "2",
            str(frame_path),
        ]
        proc = subprocess.run(frame_cmd, capture_output=True, text=True, check=False)
        if proc.returncode == 0 and frame_path.is_file() and frame_path.stat().st_size > 0:
            frame_paths.append(frame_path)

    return ExtractedMedia(audio_path=audio_path, frame_paths=frame_paths, probe=probe)


def run_ocr_on_frames(frame_paths: list[Path], settings: Settings) -> str:
    """Run Tesseract OCR across keyframes using TESSDATA_PREFIX from the environment."""
    if not frame_paths:
        return ""

    tesseract_bin = resolve_binary("tesseract")
    pytesseract.pytesseract.tesseract_cmd = tesseract_bin

    previous_prefix = os.environ.get("TESSDATA_PREFIX")
    config = "--psm 6"
    if settings.tessdata_prefix:
        os.environ["TESSDATA_PREFIX"] = settings.tessdata_prefix

    seen_lines: set[str] = set()
    ordered_lines: list[str] = []

    try:
        for frame_path in frame_paths:
            with Image.open(frame_path) as image:
                raw_text = pytesseract.image_to_string(
                    image,
                    lang=settings.ocr_languages,
                    config=config,
                )
            for raw_line in raw_text.splitlines():
                cleaned = " ".join(raw_line.split())
                if len(cleaned) < 2:
                    continue
                lowered = cleaned.lower()
                if lowered not in seen_lines:
                    seen_lines.add(lowered)
                    ordered_lines.append(cleaned)
    finally:
        if settings.tessdata_prefix:
            if previous_prefix is None:
                os.environ.pop("TESSDATA_PREFIX", None)
            else:
                os.environ["TESSDATA_PREFIX"] = previous_prefix

    return "\n".join(ordered_lines)


def analyze_uploaded_video(
    upload_stream: BinaryIO,
    *,
    filename: str | None,
    settings: Settings,
    transcriber: Transcriber,
    scratch_base_dir: Path | None = None,
) -> MediaAnalysisOutput:
    """Process an uploaded video in an isolated temp dir, always purged in `finally`."""
    suffix = Path(filename or "upload.mp4").suffix or ".mp4"
    temp_dir = tempfile.TemporaryDirectory(
        prefix="hooklab_",
        dir=str(scratch_base_dir) if scratch_base_dir else None,
    )
    try:
        scratch_dir = Path(temp_dir.name)
        video_path = scratch_dir / f"input{suffix}"
        stream_upload_with_limit(
            upload_stream,
            video_path,
            max_bytes=settings.max_upload_bytes,
        )
        probe = probe_video(video_path, max_duration_sec=settings.max_duration_sec)
        extracted = extract_audio_and_frames(video_path, scratch_dir, probe, settings)
        transcript = transcriber.transcribe(extracted.audio_path)
        ocr_text = run_ocr_on_frames(extracted.frame_paths, settings)
        return MediaAnalysisOutput(
            clip_duration_sec=probe.duration_sec,
            detected_language=transcript.language,
            transcript=transcript.text,
            ocr_text=ocr_text,
            frames_extracted=len(extracted.frame_paths),
        )
    finally:
        temp_dir.cleanup()
