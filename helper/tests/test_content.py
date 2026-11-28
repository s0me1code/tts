"""Content adapters: URL build + parse with mocked HTTP (no live scrape)."""

from __future__ import annotations

import unittest
from unittest.mock import patch

from app.content import ContentError, fetch_chapter, fetch_languages, search_novels
from app.content.scrape_adapter import (
    normalize_langselector_code,
    parse_langselector,
)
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

    def test_chapter_translates_when_language_code_set(self) -> None:
        html = """
        <html><body>
          <h1>Chapter 1</h1>
          <div id="chr-content"><p>Once upon a time.</p></div>
        </body></html>
        """
        with (
            patch("app.content.scrape_adapter.http_get_text", return_value=html),
            patch(
                "app.translate.translate_text",
                return_value="Es war einmal.",
            ) as translate_mock,
        ):
            out = fetch_chapter(PHOENIX, "shadow-slave", 1, language_code="de")
        translate_mock.assert_called_once_with("Once upon a time.", "de")
        self.assertEqual(out["text"], "Es war einmal.")
        self.assertEqual(out["languageCode"], "de")
        self.assertEqual(out["title"], "Chapter 1")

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


LANGSELECTOR_HTML = """
<html><body>
  <select id="langselector" class="language-combo w-100">
    <option value="">Original / English</option>
    <option value="af">Afrikaans</option>
    <option value="de">German</option>
    <option value="zh-CN">Chinese (Simplified)</option>
    <option value="zh-TW">Chinese (Traditional)</option>
    <option value="ja">Japanese</option>
  </select>
</body></html>
"""


class LangselectorParseTest(unittest.TestCase):
    def test_normalize_codes(self) -> None:
        self.assertEqual(normalize_langselector_code(""), "en")
        self.assertEqual(normalize_langselector_code("zh-CN"), "zh")
        self.assertEqual(normalize_langselector_code("zh-TW"), "zh-TW")
        self.assertEqual(normalize_langselector_code("de"), "de")

    def test_parse_langselector_options(self) -> None:
        langs = parse_langselector(LANGSELECTOR_HTML)
        by_code = {row["code"]: row["label"] for row in langs}
        self.assertEqual(by_code["en"], "English")
        self.assertEqual(by_code["af"], "Afrikaans")
        self.assertEqual(by_code["de"], "German")
        self.assertEqual(by_code["zh"], "Chinese (Simplified)")
        self.assertEqual(by_code["zh-TW"], "Chinese (Traditional)")
        self.assertEqual(by_code["ja"], "Japanese")

    def test_parse_missing_langselector_raises(self) -> None:
        with self.assertRaises(ValueError):
            parse_langselector("<html><body>no select</body></html>")


class ContentLanguagesTest(unittest.TestCase):
    def test_fetch_languages_from_probe_chapter(self) -> None:
        with patch(
            "app.content.scrape_adapter.http_get_text",
            return_value=LANGSELECTOR_HTML,
        ):
            langs = fetch_languages(PHOENIX, "shadow-slave", 1)
        codes = [row["code"] for row in langs]
        self.assertEqual(codes, ["en", "af", "de", "zh", "zh-TW", "ja"])

    def test_fetch_languages_falls_back_to_chapter_js(self) -> None:
        """Phoenix chapter HTML has empty box-setting-ajax; select lives in JS."""
        chapter_html = """
        <html><body>
          <div class="box-setting-ajax"></div>
          <script src="/frontend/js/chapter.min.js?ver=3.56"></script>
        </body></html>
        """
        js_body = (
            'var tpl=`<select id="langselector" class="language-combo w-100">'
            '<option value="en">Original / English</option>'
            '<option value="de">German</option>'
            "</select>`;"
        )

        def fake_get(url: str, **_kwargs: object) -> str:
            if "chapter.min.js" in url:
                return js_body
            return chapter_html

        with patch(
            "app.content.scrape_adapter.http_get_text",
            side_effect=fake_get,
        ):
            langs = fetch_languages(PHOENIX, "mysteries-of-immortal-puppet-master", 1)
        self.assertEqual(
            langs,
            [
                {"code": "en", "label": "English"},
                {"code": "de", "label": "German"},
            ],
        )

    def test_api_family_rejected(self) -> None:
        with self.assertRaises(ContentError):
            fetch_languages(ARCHIVE, "1", 1)


if __name__ == "__main__":
    unittest.main()
