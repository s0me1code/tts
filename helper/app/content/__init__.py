"""Helper-owned content adapters (api + scrape families)."""

from __future__ import annotations

from typing import Any

from app.content.api_adapter import fetch_api_chapter, search_api
from app.content.scrape_adapter import fetch_scrape_chapter, search_scrape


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
) -> dict[str, str]:
    family = adapter.get("family")
    if family == "api":
        return fetch_api_chapter(adapter, novel_key, chapter)
    if family == "scrape":
        return fetch_scrape_chapter(adapter, novel_key, chapter)
    if family == "paste":
        raise ContentError("paste sources do not support chapter fetch")
    raise ContentError(f"unknown adapter family: {family!r}")
