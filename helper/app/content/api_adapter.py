"""Novel Archive–shaped JSON API adapter."""

from __future__ import annotations

from typing import Any

from app.content.http import http_get_json
from app.content.urls import build_api_chapter_url, build_search_url


def _as_list(value: Any) -> list[Any]:
    if isinstance(value, list):
        return value
    return []


def _novel_key(item: dict[str, Any]) -> str | None:
    for key in ("id", "novelId", "novel_id", "slug", "key"):
        val = item.get(key)
        if val is not None and str(val).strip():
            return str(val).strip()
    return None


def _novel_title(item: dict[str, Any]) -> str:
    for key in ("title", "name", "novelName", "novel_name"):
        val = item.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return "Untitled"


def search_api(
    adapter: dict[str, Any],
    query: str,
    page: int = 1,
    language_filter: str | None = None,
) -> list[dict[str, str]]:
    url = build_search_url(
        adapter,
        query.strip(),
        max(1, int(page)),
        language_filter=language_filter,
    )
    data = http_get_json(url)
    if isinstance(data, list):
        items = data
    elif isinstance(data, dict):
        items = (
            _as_list(data.get("novels"))
            or _as_list(data.get("results"))
            or _as_list(data.get("data"))
            or _as_list(data.get("items"))
        )
    else:
        items = []

    out: list[dict[str, str]] = []
    for raw in items:
        if not isinstance(raw, dict):
            continue
        key = _novel_key(raw)
        if not key:
            continue
        out.append({"novelKey": key, "title": _novel_title(raw)})
    return out


def fetch_api_chapter(
    adapter: dict[str, Any],
    novel_key: str,
    chapter: int,
) -> dict[str, str]:
    n = int(chapter)
    if n < 1:
        raise ValueError("chapter must be >= 1")
    url = build_api_chapter_url(adapter, novel_key.strip(), n)
    data = http_get_json(url)
    if not isinstance(data, dict):
        raise ValueError("chapter response must be a JSON object")

    # Novel Archive nests payload under { chapter: { content, name, number } }.
    chapter_obj = data.get("chapter") if isinstance(data.get("chapter"), dict) else None
    data_obj = data.get("data") if isinstance(data.get("data"), dict) else None

    text = ""
    for blob in (data, chapter_obj, data_obj):
        if not isinstance(blob, dict):
            continue
        for key in ("content", "text", "body", "chapterContent", "html"):
            val = blob.get(key)
            if isinstance(val, str) and val.strip():
                text = val.strip()
                break
        if text:
            break

    if not text:
        raise ValueError("chapter response missing content")

    title = ""
    for blob in (chapter_obj, data, data_obj):
        if not isinstance(blob, dict):
            continue
        for key in ("title", "chapterTitle", "name"):
            val = blob.get(key)
            if isinstance(val, str) and val.strip():
                title = val.strip()
                break
        if title:
            break

    # Strip simple HTML if the API returns markup.
    if "<" in text and ">" in text:
        text = _strip_tags(text)

    return {"text": text, "title": title or f"Chapter {n}"}


def _strip_tags(html: str) -> str:
    import re

    no_script = re.sub(
        r"<(script|style)[^>]*>.*?</\1>",
        "",
        html,
        flags=re.I | re.S,
    )
    text = re.sub(r"<br\s*/?>", "\n", no_script, flags=re.I)
    text = re.sub(r"</p\s*>", "\n\n", text, flags=re.I)
    text = re.sub(r"<[^>]+>", "", text)
    text = (
        text.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", '"')
    )
    return re.sub(r"\n{3,}", "\n\n", text).strip()
