"""Swappable LLM hook-classification interface and Gemini implementation."""

from __future__ import annotations

from collections.abc import Callable
from typing import Protocol

from pydantic import ValidationError

from app.schemas import ALLOWED_HOOK_TYPES, HookClassification, HookClassificationPayload


class ClassificationError(RuntimeError):
    """Raised when the LLM provider is unconfigured, fails, or returns invalid JSON."""


class HookClassifier(Protocol):
    """Small swappable interface so AI providers can be changed cleanly."""

    def classify(
        self,
        *,
        transcript: str,
        ocr_text: str,
        caption: str,
    ) -> HookClassification: ...


def build_classification_prompt(
    *,
    transcript: str,
    ocr_text: str,
    caption: str,
    retry_reason: str | None = None,
) -> str:
    """Build strict JSON prompt covering English, Hindi, Hinglish, and missing signals."""
    hook_list = "\n".join(f"- {name}" for name in ALLOWED_HOOK_TYPES)
    retry_block = ""
    if retry_reason:
        retry_block = (
            "\n\nPREVIOUS OUTPUT WAS INVALID JSON OR FAILED SCHEMA VALIDATION. "
            f"Fix this error strictly: {retry_reason}\n"
            "Return ONLY a single valid JSON object matching the exact schema."
        )

    return (
        "You are an Instagram Reel hook analyst supporting English, Hindi, Hinglish, and Telugu.\n"
        "Analyze ONLY the opening hook signals below and return strict JSON.\n\n"
        "Allowed values for hook_type (pick the single best match):\n"
        f"{hook_list}\n\n"
        "Rules:\n"
        "- If transcript is empty, classify using ocr_text and caption.\n"
        "- If ocr_text is empty, classify using transcript and caption.\n"
        "- language should be a short tag such as en, hi, hinglish, te, or multi.\n"
        "- why_it_works must be exactly one concise sentence.\n"
        "- confidence must be a number between 0.0 and 1.0.\n\n"
        f"Spoken transcript (first 5s): {transcript or '[EMPTY]'}\n"
        f"On-screen OCR text (frames 0s, 1.5s, 3s): {ocr_text or '[EMPTY]'}\n"
        f"Caption: {caption or '[EMPTY]'}"
        f"{retry_block}"
    )


class GeminiHookClassifier:
    """Primary hook classifier powered by Google's `google-genai` SDK."""

    def __init__(
        self,
        *,
        api_key: str | None,
        model_name: str,
        prompt_version: str = "v2.0",
        raw_generate_fn: Callable[[str], str] | None = None,
    ) -> None:
        self.api_key = api_key
        self.model_name = model_name
        self.prompt_version = prompt_version
        self._raw_generate_fn = raw_generate_fn
        self._client = None

    def _call_model(self, prompt: str) -> str:
        if self._raw_generate_fn is not None:
            return self._raw_generate_fn(prompt)

        if not self.api_key:
            raise ClassificationError("GEMINI_API_KEY is not configured.")

        from google import genai
        from google.genai import types

        if self._client is None:
            self._client = genai.Client(api_key=self.api_key)

        response = self._client.models.generate_content(
            model=self.model_name,
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.1,
                response_mime_type="application/json",
                response_schema=HookClassificationPayload,
            ),
        )
        return response.text or ""

    def classify(
        self,
        *,
        transcript: str,
        ocr_text: str,
        caption: str,
    ) -> HookClassification:
        clean_transcript = transcript.strip()
        clean_ocr = ocr_text.strip()
        clean_caption = caption.strip()

        if not clean_transcript and not clean_ocr and not clean_caption:
            return HookClassification(
                hook_type="Pattern Interrupt",
                language="unknown",
                hook_text="",
                why_it_works="No speech, on-screen text, or caption was detected in the opening.",
                confidence=0.1,
                prompt_version=self.prompt_version,
            )

        last_error: str | None = None
        for attempt in range(2):
            prompt = build_classification_prompt(
                transcript=clean_transcript,
                ocr_text=clean_ocr,
                caption=clean_caption,
                retry_reason=last_error if attempt == 1 else None,
            )
            raw_text = self._call_model(prompt)
            try:
                parsed = HookClassificationPayload.model_validate_json(raw_text)
                return HookClassification(
                    **parsed.model_dump(),
                    prompt_version=self.prompt_version,
                )
            except (ValidationError, ValueError) as exc:
                last_error = type(exc).__name__

        raise ClassificationError(
            f"Classifier returned invalid JSON after retry ({last_error})."
        )
