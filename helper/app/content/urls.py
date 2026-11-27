"""URL builders for api / scrape adapter path templates."""

from __future__ import annotations

from typing import Any
from urllib.parse import quote


def normalize_base_url(url: str) -> str:
    trimmed = (url or "").strip().rstrip("/")
    if not trimmed:
        return ""
    if trimmed.lower().startswith(("http://", "https://")):
        return trimmed
    return f"https://{trimmed}"


def fill(template: str, vars: dict[str, str | int]) -> str:
    import re

    def repl(match: re.Match[str]) -> str:
        key = match.group(1)
        if key not in vars:
            return match.group(0)
        return quote(str(vars[key]), safe="")

    return re.sub(r"\{(\w+)\}", repl, template)


def join_url(base_url: str, path: str) -> str:
    base = normalize_base_url(base_url).rstrip("/")
    rel = (path or "").lstrip("/")
    return f"{base}/{rel}"


def build_search_url(
    adapter: dict[str, Any],
    query: str,
    page: int = 1,
    language_filter: str | None = None,
) -> str:
    """Build search URL. Optional language_filter is Phoenix country_id (appended as country=)."""
    vars: dict[str, str | int] = {"query": query, "page": page}
    if language_filter:
        vars["country"] = language_filter
    path = str(adapter["searchPath"])
    url = join_url(str(adapter["baseUrl"]), fill(path, vars))
    # When searchPath has no {country} placeholder, append as query param.
    if language_filter and "{country}" not in path:
        sep = "&" if "?" in url else "?"
        url = f"{url}{sep}country={quote(str(language_filter), safe='')}"
    return url


def build_api_chapter_url(adapter: dict[str, Any], novel_id: str, n: int) -> str:
    return join_url(
        str(adapter["baseUrl"]),
        fill(str(adapter["chapterPath"]), {"id": novel_id, "n": n}),
    )


def build_scrape_chapter_url(adapter: dict[str, Any], slug: str, n: int) -> str:
    return join_url(
        str(adapter["baseUrl"]),
        fill(str(adapter["chapterPathPattern"]), {"slug": slug, "n": n}),
    )
