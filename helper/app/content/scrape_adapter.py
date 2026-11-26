"""Novel Phoenix / NovelFire–shaped HTML scrape adapter."""

from __future__ import annotations

import re
from html.parser import HTMLParser
from typing import Any
from urllib.parse import urljoin, urlparse

from app.content.http import http_get_text
from app.content.urls import build_scrape_chapter_url, build_search_url, normalize_base_url


class _TextCollector(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self._parts: list[str] = []
        self._skip = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in {"script", "style", "noscript"}:
            self._skip += 1
            return
        if self._skip:
            return
        if tag in {"br", "p", "div", "h1", "h2", "h3", "li"}:
            self._parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if tag in {"script", "style", "noscript"} and self._skip:
            self._skip -= 1
            return
        if self._skip:
            return
        if tag in {"p", "div", "h1", "h2", "h3", "li"}:
            self._parts.append("\n")

    def handle_data(self, data: str) -> None:
        if self._skip:
            return
        if data.strip():
            self._parts.append(data)

    def text(self) -> str:
        joined = "".join(self._parts)
        joined = re.sub(r"[ \t]+\n", "\n", joined)
        joined = re.sub(r"\n{3,}", "\n\n", joined)
        return joined.strip()


def _html_to_text(html: str) -> str:
    parser = _TextCollector()
    parser.feed(html)
    parser.close()
    return parser.text()


def _extract_by_id_or_class(html: str, *, element_id: str | None = None, class_name: str | None = None) -> str | None:
    if element_id:
        pattern = rf'<[^>]+id=["\']?{re.escape(element_id)}["\']?[^>]*>(.*?)</(?:div|article|section)>'
        match = re.search(pattern, html, flags=re.I | re.S)
        if match:
            return match.group(1)
    if class_name:
        pattern = (
            rf'<[^>]+class=["\'][^"\']*\b{re.escape(class_name)}\b[^"\']*["\'][^>]*>'
            rf"(.*?)</(?:div|article|section)>"
        )
        match = re.search(pattern, html, flags=re.I | re.S)
        if match:
            return match.group(1)
    return None


def search_scrape(adapter: dict[str, Any], query: str, page: int = 1) -> list[dict[str, str]]:
    url = build_search_url(adapter, query.strip(), max(1, int(page)))
    html = http_get_text(url)
    base = normalize_base_url(str(adapter.get("baseUrl") or ""))
    results: list[dict[str, str]] = []
    seen: set[str] = set()

    # Phoenix / NovelFire: /novel/{slug} (relative or absolute)
    for match in re.finditer(
        r'<a[^>]+href=["\']([^"\']*?/novel/([^/"\'?#]+))/?["\'][^>]*>(.*?)</a>',
        html,
        flags=re.I | re.S,
    ):
        href, slug, inner = match.group(1), match.group(2), match.group(3)
        slug = slug.strip().lower()
        if not slug or slug in seen:
            continue
        # Skip chapter deep-links (/novel/slug/chapter-1) — path after slug.
        path_after = href.split(f"/novel/{slug}", 1)[-1]
        if path_after.strip("/"):
            continue
        title = _html_to_text(inner) or slug.replace("-", " ").title()
        _ = urljoin(base + "/", href.lstrip("/"))
        seen.add(slug)
        results.append({"novelKey": slug, "title": title})

    return results


def fetch_scrape_chapter(
    adapter: dict[str, Any],
    novel_key: str,
    chapter: int,
) -> dict[str, str]:
    n = int(chapter)
    if n < 1:
        raise ValueError("chapter must be >= 1")
    slug = novel_key.strip()
    url = build_scrape_chapter_url(adapter, slug, n)
    html = http_get_text(url)

    body = (
        _extract_by_id_or_class(html, element_id="chr-content")
        or _extract_by_id_or_class(html, class_name="chr-c")
        or _extract_by_id_or_class(html, class_name="chapter-content")
        or _extract_by_id_or_class(html, element_id="chapter-content")
    )
    if not body:
        raise ValueError(f"could not find chapter content at {urlparse(url).path}")

    text = _html_to_text(body)
    if not text:
        raise ValueError("chapter content was empty")

    title_match = re.search(
        r"<h1[^>]*>(.*?)</h1>",
        html,
        flags=re.I | re.S,
    )
    title = _html_to_text(title_match.group(1)) if title_match else f"Chapter {n}"
    return {"text": text, "title": title}
