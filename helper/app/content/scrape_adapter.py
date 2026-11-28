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
        if tag in {"script", "style", "noscript", "iframe"}:
            self._skip += 1
            return
        if self._skip:
            return
        if tag in {"br", "p", "div", "h1", "h2", "h3", "li"}:
            self._parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if tag in {"script", "style", "noscript", "iframe"} and self._skip:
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


def _extract_by_id(html: str, element_id: str) -> str | None:
    """Match an element by id; use a depth-aware scan so nested divs don't truncate early."""
    open_re = re.compile(
        rf"<(div|article|section)([^>]*\sid=[\"']?{re.escape(element_id)}[\"']?[^>]*)>",
        flags=re.I,
    )
    match = open_re.search(html)
    if not match:
        return None
    tag = match.group(1).lower()
    start = match.end()
    depth = 1
    pos = start
    tag_re = re.compile(rf"</?{tag}\b[^>]*>", flags=re.I)
    while depth > 0:
        next_tag = tag_re.search(html, pos)
        if not next_tag:
            return html[start:]
        token = next_tag.group(0)
        if token.startswith("</"):
            depth -= 1
        elif not token.endswith("/>"):
            depth += 1
        pos = next_tag.end()
        if depth == 0:
            return html[start : next_tag.start()]
    return None


def _extract_by_class(html: str, class_name: str) -> str | None:
    """Exact class-token match (avoids matching `d-chapter-content` for `chapter-content`)."""
    open_re = re.compile(
        rf"<(div|article|section)([^>]*\sclass=[\"']([^\"']*)[\"'][^>]*)>",
        flags=re.I,
    )
    for match in open_re.finditer(html):
        classes = match.group(3).split()
        if class_name not in classes:
            continue
        tag = match.group(1).lower()
        start = match.end()
        depth = 1
        pos = start
        tag_re = re.compile(rf"</?{tag}\b[^>]*>", flags=re.I)
        while depth > 0:
            next_tag = tag_re.search(html, pos)
            if not next_tag:
                return html[start:]
            token = next_tag.group(0)
            if token.startswith("</"):
                depth -= 1
            elif not token.endswith("/>"):
                depth += 1
            pos = next_tag.end()
            if depth == 0:
                return html[start : next_tag.start()]
    return None


def _extract_chapter_body(html: str) -> str | None:
    """
    Prefer real chapter text containers. Novel Phoenix puts prose in `#content`
    inside `#chapter-container.d-chapter-content` (the outer box is mostly ads).
    """
    candidates: list[str] = []
    for element_id in (
        "chr-content",
        "content",
        "chapter-content",
        "novel-content",
    ):
        found = _extract_by_id(html, element_id)
        if found is not None:
            candidates.append(found)
    for class_name in ("chr-c", "chapter-content", "text-left"):
        found = _extract_by_class(html, class_name)
        if found is not None:
            candidates.append(found)

    best: str | None = None
    best_len = 0
    for body in candidates:
        text = _html_to_text(body)
        if len(text) > best_len:
            best = body
            best_len = len(text)
    return best if best_len > 0 else None


def search_scrape(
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
        # Keep only the first line of noisy search cards.
        title = title.split("\n", 1)[0].strip() or slug.replace("-", " ").title()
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

    body = _extract_chapter_body(html)
    if body is None:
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


#: Google Translate widget values → Kitchen language codes we already use.
_LANGSELECTOR_CODE_MAP: dict[str, str] = {
    "zh-cn": "zh",
    "zh-CN": "zh",
    "zh_cn": "zh",
}


def normalize_langselector_code(raw: str) -> str:
    """Map option value to a stable Kitchen code (e.g. zh-CN → zh)."""
    value = (raw or "").strip()
    if not value:
        return "en"
    mapped = _LANGSELECTOR_CODE_MAP.get(value) or _LANGSELECTOR_CODE_MAP.get(
        value.lower()
    )
    if mapped:
        return mapped
    # Keep region variants like zh-TW; otherwise lowercase BCP-ish codes.
    if "-" in value:
        primary, _, rest = value.partition("-")
        if primary.lower() == "zh" and rest.upper() == "TW":
            return "zh-TW"
        return f"{primary.lower()}-{rest}"
    return value.lower()


def parse_langselector(html: str) -> list[dict[str, str]]:
    """
    Parse Phoenix / NovelFire `select#langselector` options.
    Returns unique `{code, label}` rows (Kitchen-facing codes).
    """
    select_re = re.compile(
        r"<select([^>]*\sid=[\"']?langselector[\"']?[^>]*)>(.*?)</select>",
        flags=re.I | re.S,
    )
    match = select_re.search(html)
    if not match:
        raise ValueError("could not find #langselector on chapter page")

    body = match.group(2)
    option_re = re.compile(
        r"<option\b([^>]*)>(.*?)</option>",
        flags=re.I | re.S,
    )
    value_re = re.compile(r"\bvalue\s*=\s*[\"']([^\"']*)[\"']", flags=re.I)

    results: list[dict[str, str]] = []
    seen: set[str] = set()
    for opt in option_re.finditer(body):
        attrs, inner = opt.group(1), opt.group(2)
        value_match = value_re.search(attrs)
        raw_value = value_match.group(1) if value_match else ""
        label = _html_to_text(inner).strip()
        if not label:
            continue
        # Skip redundant "Original …" when value is empty and English already listed.
        code = normalize_langselector_code(raw_value)
        label_lower = label.lower()
        if (
            not raw_value.strip()
            and "original" in label_lower
            and code == "en"
            and "en" in seen
        ):
            continue
        if code in seen:
            continue
        seen.add(code)
        # Prefer clean labels: strip "Original / " prefix for English.
        if code == "en" and label_lower.startswith("original"):
            label = "English"
        results.append({"code": code, "label": label})
    if not results:
        raise ValueError("#langselector had no usable language options")
    return results


def _langselector_script_urls(adapter: dict[str, Any], chapter_html: str) -> list[str]:
    """Candidate JS URLs that may embed the `#langselector` markup (Phoenix/NovelFire)."""
    base = normalize_base_url(str(adapter.get("baseUrl") or ""))
    urls: list[str] = []
    seen: set[str] = set()

    def add(url: str) -> None:
        if not url or url in seen:
            return
        seen.add(url)
        urls.append(url)

    for match in re.finditer(
        r'<script[^>]+src=["\']([^"\']+)["\']',
        chapter_html,
        flags=re.I,
    ):
        src = match.group(1).strip()
        if "chapter" not in src.lower() and "translate" not in src.lower():
            continue
        if src.startswith("//"):
            add("https:" + src)
        elif src.startswith("http://") or src.startswith("https://"):
            add(src)
        elif base:
            add(urljoin(base + "/", src.lstrip("/")))

    if base:
        add(f"{base}/frontend/js/chapter.min.js")
        add(f"{base}/frontend/js/chapter.js")
    return urls


def fetch_scrape_languages(
    adapter: dict[str, Any],
    novel_key: str,
    chapter: int = 1,
) -> list[dict[str, str]]:
    """
    Discover `#langselector` languages for a scrape source.

    Phoenix injects the select via chapter JS into `.box-setting-ajax`, so the
    static chapter HTML usually lacks it — fall back to frontend chapter JS.
    """
    n = int(chapter)
    if n < 1:
        raise ValueError("chapter must be >= 1")
    slug = novel_key.strip()
    if not slug:
        raise ValueError("novelKey is required")
    url = build_scrape_chapter_url(adapter, slug, n)
    html = http_get_text(url)
    try:
        return parse_langselector(html)
    except ValueError:
        pass

    last_error: Exception | None = None
    for script_url in _langselector_script_urls(adapter, html):
        try:
            script = http_get_text(script_url)
        except Exception as exc:  # noqa: BLE001 — try next candidate
            last_error = exc
            continue
        try:
            return parse_langselector(script)
        except ValueError as exc:
            last_error = exc
            continue

    if last_error is not None:
        raise ValueError(
            f"could not find #langselector on chapter page or frontend JS: {last_error}"
        ) from last_error
    raise ValueError("could not find #langselector on chapter page or frontend JS")
