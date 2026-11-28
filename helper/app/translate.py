"""Translate paragraphs via Google's public translateHtml widget (same as NovelPhoenix language menu)."""

from __future__ import annotations

import html
import json
import urllib.error
import urllib.request
from collections.abc import Callable, Iterator

#: Kitchen / source language codes → Google Translate targets.
#: Unknown ISO-ish codes (Phoenix #langselector) pass through after normalize.
TRANSLATE_TARGETS: dict[str, str] = {
    "en": "en",
    "zh": "zh-CN",
    "zh-cn": "zh-CN",
    "zh-tw": "zh-TW",
    "ja": "ja",
    "es": "es",
    "fr": "fr",
    "hi": "hi",
    "it": "it",
    "pt": "pt",
    "de": "de",
    "nl": "nl",
    "ko": "ko",
    "ru": "ru",
}

_ENDPOINT = "https://translate-pa.googleapis.com/v1/translateHtml"
_WIDGET_KEY = "AIzaSyATBXajvzQLTDHEQbcpq0Ihe0vWDHmO520"
_BATCH_CHARS = 4_000


class TranslationError(RuntimeError):
    pass


def resolve_target(language_code: str) -> str:
    raw = (language_code or "").strip()
    if not raw:
        raise TranslationError("Unsupported language code: ''")
    mapped = TRANSLATE_TARGETS.get(raw) or TRANSLATE_TARGETS.get(raw.lower())
    if mapped:
        return mapped
    # Passthrough for #langselector codes (af, sq, de, zh-TW, …).
    if "-" in raw:
        primary, _, rest = raw.partition("-")
        if primary.lower() == "zh" and rest.upper() == "TW":
            return "zh-TW"
        candidate = f"{primary.lower()}-{rest}"
    else:
        candidate = raw.lower()
    if not candidate.replace("-", "").isalnum():
        raise TranslationError(f"Unsupported language code: {language_code!r}")
    return candidate


def _batches(texts: list[str]) -> Iterator[list[str]]:
    batch: list[str] = []
    size = 0
    for text in texts:
        if batch and size + len(text) > _BATCH_CHARS:
            yield batch
            batch, size = [], 0
        batch.append(text)
        size += len(text)
    if batch:
        yield batch


def _translate_batch(texts: list[str], target: str) -> list[str]:
    body = [[[html.escape(text, quote=False) for text in texts], "auto", target], "te_lib"]
    payload = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(
        _ENDPOINT,
        data=payload,
        headers={
            "Content-Type": "application/json+protobuf",
            "X-Goog-API-Key": _WIDGET_KEY,
            "User-Agent": "Mozilla/5.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            data = json.loads(response.read().decode("utf-8"))
        translated = data[0]
    except (urllib.error.HTTPError, urllib.error.URLError, ValueError, IndexError, TypeError, KeyError) as error:
        raise TranslationError(f"Translating to {target} failed: {error}") from error
    if not isinstance(translated, list) or len(translated) != len(texts):
        raise TranslationError(
            f"Google returned {target} text that doesn't line up with the paragraphs"
        )
    return [html.unescape(str(text)).strip() for text in translated]


def split_paragraphs(text: str) -> list[str]:
    parts = [p.strip() for p in text.replace("\r\n", "\n").split("\n\n")]
    return [p for p in parts if p] or ([text.strip()] if text.strip() else [])


def translate_paragraphs(
    paragraphs: list[str],
    language_code: str,
    on_progress: Callable[[float], None] | None = None,
) -> list[str]:
    """Translate each paragraph; returns one string per input paragraph.

    ``on_progress`` receives a 0–1 fraction (paragraphs completed / total).
    """
    target = resolve_target(language_code)
    if not paragraphs:
        return []
    out: list[str] = []
    total = len(paragraphs)
    done = 0
    for batch in _batches(paragraphs):
        out.extend(_translate_batch(batch, target))
        done += len(batch)
        if on_progress is not None and total > 0:
            on_progress(done / total)
    return out


def translate_text(text: str, language_code: str) -> str:
    """Translate plain text to the Kitchen language code; preserves paragraph breaks."""
    paragraphs = split_paragraphs(text)
    if not paragraphs:
        return ""
    return "\n\n".join(translate_paragraphs(paragraphs, language_code))
