"""Helper-owned content adapters (api + scrape families)."""

from __future__ import annotations

from typing import Any

from app.content.api_adapter import fetch_api_chapter, search_api
from app.content.scrape_adapter import (
    fetch_scrape_chapter,
    fetch_scrape_languages,
    search_scrape,
)


class ContentError(ValueError):
    """Invalid adapter config or unsupported operation."""


def search_novels(
    adapter: dict[str, Any],
    query: str,
    page: int = 1,
    language_filter: str | None = None,
) -> list[dict[str, str]]:
    family = adapter.get("family")
    if family == "api":
        return search_api(adapter, query, page, language_filter=language_filter)
    if family == "scrape":
        return search_scrape(adapter, query, page, language_filter=language_filter)
    if family == "paste":
        raise ContentError("paste sources do not support search")
    raise ContentError(f"unknown adapter family: {family!r}")


def fetch_chapter(
    adapter: dict[str, Any],
    novel_key: str,
    chapter: int,
    language_code: str | None = None,
) -> dict[str, str]:
    """Fetch chapter text; optionally Google-translate to ``language_code``."""
    family = adapter.get("family")
    if family == "api":
        out = fetch_api_chapter(adapter, novel_key, chapter)
    elif family == "scrape":
        out = fetch_scrape_chapter(adapter, novel_key, chapter)
    elif family == "paste":
        raise ContentError("paste sources do not support chapter fetch")
    else:
        raise ContentError(f"unknown adapter family: {family!r}")

    code = (language_code or "").strip()
    if not code:
        return out

    # Local import avoids content↔translate cycles at module load.
    from app.translate import translate_text

    translated = translate_text(out["text"], code)
    return {
        "text": translated,
        "title": out.get("title") or f"Chapter {chapter}",
        "languageCode": code,
    }


def fetch_languages(
    adapter: dict[str, Any],
    novel_key: str,
    chapter: int = 1,
) -> list[dict[str, str]]:
    """Discover site `#langselector` languages (scrape family only)."""
    family = adapter.get("family")
    if family == "scrape":
        return fetch_scrape_languages(adapter, novel_key, chapter)
    if family == "api":
        raise ContentError("api sources do not expose a #langselector")
    if family == "paste":
        raise ContentError("paste sources do not support language discovery")
    raise ContentError(f"unknown adapter family: {family!r}")
