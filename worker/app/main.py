"""FastAPI worker entrypoint for Reel Hook Research Tool (Phase 2)."""

from __future__ import annotations

import shutil
import time
import uuid
from datetime import UTC, datetime

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile, status

from app.auth import verify_worker_secret
from app.classifier import ClassificationError, GeminiHookClassifier, HookClassifier
from app.config import Settings, get_settings
from app.logging_safe import get_safe_logger, log_event
from app.media import (
    FasterWhisperTranscriber,
    MediaProcessingError,
    MediaTooLargeError,
    MediaValidationError,
    Transcriber,
    analyze_uploaded_video,
)
from app.schemas import AnalyzeResponse, PermalinkRequest, PermalinkResponse
from app.store import NoopPermalinkStore, PermalinkStore, PostgresPermalinkStore

logger = get_safe_logger()

app = FastAPI(
    title="Reel Hook Research Worker",
    version="0.2.0",
    description="Compliant media extraction, OCR, and AI hook-classification worker.",
)

_cached_transcriber: FasterWhisperTranscriber | None = None


def get_transcriber(settings: Settings = Depends(get_settings)) -> Transcriber:
    """Provide the configured speech-to-text transcriber (overridable in tests)."""
    global _cached_transcriber
    if _cached_transcriber is None or _cached_transcriber.model_size != settings.whisper_model_size:
        _cached_transcriber = FasterWhisperTranscriber(model_size=settings.whisper_model_size)
    return _cached_transcriber


def get_classifier(settings: Settings = Depends(get_settings)) -> HookClassifier:
    """Provide the configured hook classifier (overridable in tests)."""
    return GeminiHookClassifier(
        api_key=settings.gemini_api_key,
        model_name=settings.gemini_model,
        prompt_version=settings.prompt_version,
    )


def get_permalink_store(settings: Settings = Depends(get_settings)) -> PermalinkStore:
    """Provide permalink storage backend (noop when DATABASE_URL is unset)."""
    if settings.database_url:
        return PostgresPermalinkStore(settings.database_url)
    return NoopPermalinkStore()


@app.get("/health")
async def health(settings: Settings = Depends(get_settings)) -> dict[str, object]:
    """Return service health and local dev environment readiness flags.

    Note: Remove or protect `ffmpeg_on_path` and `database_configured` before
    any public deployment.
    """
    return {
        "status": "ok",
        "service": "reel-hook-worker",
        "timestamp": datetime.now(UTC).isoformat(),
        "ffmpeg_on_path": shutil.which("ffmpeg") is not None,
        "database_configured": bool(settings.database_url),
    }


@app.post(
    "/analyze",
    response_model=AnalyzeResponse,
    dependencies=[Depends(verify_worker_secret)],
)
def analyze_reel(
    file: UploadFile = File(...),
    caption: str = Form(default=""),
    settings: Settings = Depends(get_settings),
    transcriber: Transcriber = Depends(get_transcriber),
    classifier: HookClassifier = Depends(get_classifier),
) -> AnalyzeResponse:
    """Extract first-5s audio/keyframes in temp dir, analyze hook, and purge temp video."""
    request_id = uuid.uuid4().hex
    started = time.perf_counter()

    try:
        media_out = analyze_uploaded_video(
            file.file,
            filename=file.filename,
            settings=settings,
            transcriber=transcriber,
        )
        classification = classifier.classify(
            transcript=media_out.transcript,
            ocr_text=media_out.ocr_text,
            caption=caption,
        )
    except MediaTooLargeError as exc:
        log_event(
            logger,
            "analyze_rejected",
            request_id=request_id,
            error_type=type(exc).__name__,
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
        )
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=str(exc),
        ) from exc
    except MediaValidationError as exc:
        log_event(
            logger,
            "analyze_invalid",
            request_id=request_id,
            error_type=type(exc).__name__,
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        )
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc
    except (MediaProcessingError, ClassificationError) as exc:
        log_event(
            logger,
            "analyze_failed",
            request_id=request_id,
            error_type=type(exc).__name__,
            status_code=status.HTTP_502_BAD_GATEWAY,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Analysis failed ({type(exc).__name__}).",
        ) from exc
    finally:
        file.file.close()

    duration_ms = int((time.perf_counter() - started) * 1000)
    log_event(
        logger,
        "analyze_completed",
        request_id=request_id,
        duration_ms=duration_ms,
        clip_duration_sec=media_out.clip_duration_sec,
        frames_extracted=media_out.frames_extracted,
        detected_language=media_out.detected_language,
        hook_type=classification.hook_type,
        prompt_version=classification.prompt_version,
        source_type="upload",
        status_code=status.HTTP_200_OK,
    )

    return AnalyzeResponse(
        request_id=request_id,
        duration_ms=duration_ms,
        clip_duration_sec=media_out.clip_duration_sec,
        detected_language=media_out.detected_language,
        transcript=media_out.transcript,
        ocr_text=media_out.ocr_text,
        frames_extracted=media_out.frames_extracted,
        classification=classification,
    )


@app.post(
    "/permalink",
    response_model=PermalinkResponse,
    dependencies=[Depends(verify_worker_secret)],
)
def ingest_permalink(
    req: PermalinkRequest,
    classifier: HookClassifier = Depends(get_classifier),
    store: PermalinkStore = Depends(get_permalink_store),
) -> PermalinkResponse:
    """Validate and store a pasted Instagram Reel permalink (`source_type = 'permalink'`)."""
    request_id = uuid.uuid4().hex
    started = time.perf_counter()

    classification = None
    if req.classify:
        try:
            classification = classifier.classify(
                transcript=req.hook_transcript,
                ocr_text="",
                caption=req.caption,
            )
        except ClassificationError as exc:
            log_event(
                logger,
                "permalink_classify_failed",
                request_id=request_id,
                error_type=type(exc).__name__,
                status_code=status.HTTP_502_BAD_GATEWAY,
            )
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Classification failed ({type(exc).__name__}).",
            ) from exc

    persisted = store.save_permalink(req, classification)
    duration_ms = int((time.perf_counter() - started) * 1000)
    log_event(
        logger,
        "permalink_ingested",
        request_id=request_id,
        duration_ms=duration_ms,
        source_type="permalink",
        persisted=persisted,
        status_code=status.HTTP_200_OK,
    )

    return PermalinkResponse(
        request_id=request_id,
        permalink=str(req.permalink),
        caption=req.caption,
        hook_transcript=req.hook_transcript,
        author_handle=req.author_handle,
        posted_at=req.posted_at,
        metrics=req.metrics,
        classification=classification,
        persisted=persisted,
    )
