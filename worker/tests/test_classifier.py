"""Unit tests for the swappable HookClassifier interface and Gemini implementation."""

from __future__ import annotations

import json

import pytest

from app.classifier import ClassificationError, GeminiHookClassifier
from app.config import Settings, get_settings
from app.schemas import ALLOWED_HOOK_TYPES


def test_gemini_model_is_configurable_via_env(monkeypatch) -> None:
    monkeypatch.setenv("GEMINI_MODEL", "gemini-4-hydrogen")
    settings: Settings = get_settings()
    assert settings.gemini_model == "gemini-4-hydrogen"


def test_classifier_retries_once_on_invalid_json_and_succeeds() -> None:
    valid_json = json.dumps(
        {
            "hook_type": "Mistake / Warning",
            "language": "hinglish",
            "hook_text": "Yeh galti mat karna",
            "why_it_works": "Triggers loss aversion in the very first second.",
            "confidence": 0.91,
        }
    )
    responses = iter(["{not valid json", valid_json])
    calls: list[str] = []

    def fake_generate(prompt: str) -> str:
        calls.append(prompt)
        return next(responses)

    classifier = GeminiHookClassifier(
        api_key="dummy-not-used",
        model_name="gemini-3.5-flash-lite",
        prompt_version="v2.0",
        raw_generate_fn=fake_generate,
    )
    result = classifier.classify(
        transcript="Yeh galti mat karna warna reach zero ho jayegi",
        ocr_text="",
        caption="Reel growth tip",
    )

    assert len(calls) == 2
    assert "INVALID JSON" in calls[1]
    assert result.hook_type == "Mistake / Warning"
    assert result.language == "hinglish"
    assert result.prompt_version == "v2.0"
    assert 0.0 <= result.confidence <= 1.0


def test_classifier_retries_once_on_invalid_hook_type() -> None:
    bad_enum = json.dumps(
        {
            "hook_type": "Not One Of The Nine",
            "language": "en",
            "hook_text": "Watch this",
            "why_it_works": "Creates intrigue.",
            "confidence": 0.7,
        }
    )
    fixed = json.dumps(
        {
            "hook_type": "Curiosity Gap",
            "language": "en",
            "hook_text": "Watch this before posting",
            "why_it_works": "Opens an explicit curiosity gap.",
            "confidence": 0.82,
        }
    )
    responses = iter([bad_enum, fixed])
    classifier = GeminiHookClassifier(
        api_key="dummy",
        model_name="gemini-3.5-flash-lite",
        raw_generate_fn=lambda _: next(responses),
    )
    result = classifier.classify(transcript="Watch this", ocr_text="", caption="")
    assert result.hook_type in ALLOWED_HOOK_TYPES
    assert result.hook_type == "Curiosity Gap"


def test_classifier_raises_after_second_invalid_response() -> None:
    classifier = GeminiHookClassifier(
        api_key="dummy",
        model_name="gemini-3.5-flash-lite",
        raw_generate_fn=lambda _: "still broken json",
    )
    with pytest.raises(ClassificationError):
        classifier.classify(transcript="Hello creators", ocr_text="", caption="")


def test_classifier_handles_empty_transcript_with_ocr_and_all_empty_inputs() -> None:
    seen_prompts: list[str] = []

    def ocr_only_generate(prompt: str) -> str:
        seen_prompts.append(prompt)
        return json.dumps(
            {
                "hook_type": "Pain Point Callout",
                "language": "en",
                "hook_text": "LOW REELS VIEWS?",
                "why_it_works": "Directly names a creator pain point via on-screen text.",
                "confidence": 0.77,
            }
        )

    classifier = GeminiHookClassifier(
        api_key="dummy",
        model_name="gemini-3.5-flash-lite",
        raw_generate_fn=ocr_only_generate,
    )

    ocr_only = classifier.classify(transcript="", ocr_text="LOW REELS VIEWS?", caption="")
    assert ocr_only.hook_type == "Pain Point Callout"
    assert len(seen_prompts) == 1

    all_empty = classifier.classify(transcript="   ", ocr_text="", caption=" ")
    assert all_empty.confidence == 0.1
    assert all_empty.language == "unknown"
    assert len(seen_prompts) == 1  # Did not waste an LLM call on completely blank signals
