"""Content adapters: URL build + parse with mocked HTTP (no live scrape)."""

from __future__ import annotations

import unittest
from unittest.mock import patch

from app.content import ContentError, fetch_chapter, search_novels
from app.content.urls import (
    build_api_chapter_url,
    build_scrape_chapter_url,
    build_search_url,
)

ARCHIVE = {
    "family": "api",
    "baseUrl": "https://novelarchive.test",
    "searchPath": "api/novels?search={query}&page={page}",
    "novelPath": "api/novels/{id}",
    "chapterPath": "api/novels/{id}/chapters/{n}",
}

PHOENIX = {
    "family": "scrape",
    "baseUrl": "https://novelphoenix.test",
    "searchPath": "search?keyword={query}&page={page}",
    "novelPathPattern": "novel/{slug}",
    "chapterPathPattern": "novel/{slug}/chapter-{n}",
    "chaptersAjaxPath": "ajax/listChapterDataAjax",
}


class ContentUrlsTest(unittest.TestCase):
    def test_build_search_and_chapter_urls(self) -> None:
        self.assertEqual(
            build_search_url(ARCHIVE, "shadow slave", 2),
            "https://novelarchive.test/api/novels?search=shadow%20slave&page=2",
        )
        self.assertEqual(
            build_api_chapter_url(ARCHIVE, "42", 3),
            "https://novelarchive.test/api/novels/42/chapters/3",
        )
        self.assertEqual(
            build_scrape_chapter_url(PHOENIX, "shadow-slave", 1),
            "https://novelphoenix.test/novel/shadow-slave/chapter-1",
        )

    def test_build_search_appends_country_filter(self) -> None:
        self.assertEqual(
            build_search_url(PHOENIX, "shadow", 1, language_filter="4"),
            "https://novelphoenix.test/search?keyword=shadow&page=1&country=4",
        )


class ContentApiTest(unittest.TestCase):
    def test_search_parses_novels_list(self) -> None:
        payload = {
            "novels": [
                {"id": "1", "title": "Shadow Slave"},
                {"novelId": "2", "name": "Other"},
            ]
        }
        with patch(
            "app.content.api_adapter.http_get_json",
            return_value=payload,
        ):
            results = search_novels(ARCHIVE, "shadow")
        self.assertEqual(
            results,
            [
                {"novelKey": "1", "title": "Shadow Slave"},
                {"novelKey": "2", "title": "Other"},
            ],
        )

    def test_chapter_extracts_text(self) -> None:
        with patch(
            "app.content.api_adapter.http_get_json",
            return_value={"title": "Ch 1", "content": "Hello <b>world</b>"},
        ):
            out = fetch_chapter(ARCHIVE, "1", 1)
        self.assertEqual(out["title"], "Ch 1")
        self.assertIn("Hello", out["text"])
        self.assertNotIn("<b>", out["text"])

    def test_chapter_extracts_nested_archive_shape(self) -> None:
        with patch(
            "app.content.api_adapter.http_get_json",
            return_value={
                "novel": {"id": "1", "title": "Shadow Slave"},
                "chapter": {
                    "number": 1,
                    "name": "Chapter 1: Nightmare Begins",
                    "content": "A frail-looking young man…",
                },
            },
        ):
            out = fetch_chapter(ARCHIVE, "1", 1)
        self.assertEqual(out["title"], "Chapter 1: Nightmare Begins")
        self.assertIn("frail-looking", out["text"])


class ContentScrapeTest(unittest.TestCase):
    def test_search_parses_novel_links(self) -> None:
        html = """
        <html><body>
          <a href="/novel/shadow-slave">Shadow Slave</a>
          <a href="/novel/shadow-slave/chapter-1">Chapter 1</a>
          <a href="https://novelphoenix.test/novel/lord-of-mysteries">Lord</a>
        </body></html>
        """
        with patch("app.content.scrape_adapter.http_get_text", return_value=html):
            results = search_novels(PHOENIX, "shadow")
        keys = [r["novelKey"] for r in results]
        self.assertEqual(keys, ["shadow-slave", "lord-of-mysteries"])

    def test_chapter_reads_chr_content(self) -> None:
        html = """
        <html><body>
          <h1>Chapter 1</h1>
          <div id="chr-content"><p>Once upon a time.</p></div>
        </body></html>
        """
        with patch("app.content.scrape_adapter.http_get_text", return_value=html):
            out = fetch_chapter(PHOENIX, "shadow-slave", 1)
        self.assertEqual(out["title"], "Chapter 1")
        self.assertIn("Once upon a time", out["text"])

    def test_chapter_prefers_content_id_over_ad_wrapper(self) -> None:
        """Novel Phoenix: outer d-chapter-content is ads; prose lives in #content."""
        html = """
        <html><body>
          <h1>Chapter 1 - Solo Farming</h1>
          <div id="chapter-container" class="d-chapter-content">
            <div class="chapter-content"><iframe src="//ads.example"></iframe></div>
            <div id="content" class="clearfix">
              <p>Sigh… I’m exhausted… completely drained.</p>
              <p>Despite his monthly salary barely reaching 2 million won.</p>
            </div>
          </div>
        </body></html>
        """
        with patch("app.content.scrape_adapter.http_get_text", return_value=html):
            out = fetch_chapter(PHOENIX, "solo-farming-in-the-tower", 1)
        self.assertIn("exhausted", out["text"])
        self.assertIn("2 million won", out["text"])
        self.assertNotIn("ads.example", out["text"])

    def test_paste_rejected(self) -> None:
        with self.assertRaises(ContentError):
            search_novels({"family": "paste"}, "x")


if __name__ == "__main__":
    unittest.main()
