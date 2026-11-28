"""Translate helper: batching + mocked Google responses."""

from __future__ import annotations

import json
import unittest
from unittest.mock import MagicMock, patch

from app.translate import (
    TranslationError,
    resolve_target,
    split_paragraphs,
    translate_paragraphs,
    translate_text,
)


class TranslateHelpersTest(unittest.TestCase):
    def test_resolve_target(self) -> None:
        self.assertEqual(resolve_target("zh"), "zh-CN")
        self.assertEqual(resolve_target("ja"), "ja")
        self.assertEqual(resolve_target("de"), "de")
        self.assertEqual(resolve_target("af"), "af")
        self.assertEqual(resolve_target("zh-TW"), "zh-TW")
        with self.assertRaises(TranslationError):
            resolve_target("")
        with self.assertRaises(TranslationError):
            resolve_target("!!!")

    def test_split_paragraphs(self) -> None:
        self.assertEqual(
            split_paragraphs("a\n\nb\n\nc"),
            ["a", "b", "c"],
        )


class TranslateTextTest(unittest.TestCase):
    def test_translate_text_joins_paragraphs(self) -> None:
        payload = json.dumps([["Hola", "Mundo"]]).encode("utf-8")

        class FakeResp:
            def __enter__(self) -> FakeResp:
                return self

            def __exit__(self, *args: object) -> None:
                return None

            def read(self) -> bytes:
                return payload

        with patch("app.translate.urllib.request.urlopen", return_value=FakeResp()):
            out = translate_text("Hello\n\nWorld", "es")
        self.assertEqual(out, "Hola\n\nMundo")

    def test_translate_mismatch_raises(self) -> None:
        payload = json.dumps([["only-one"]]).encode("utf-8")

        class FakeResp:
            def __enter__(self) -> FakeResp:
                return self

            def __exit__(self, *args: object) -> None:
                return None

            def read(self) -> bytes:
                return payload

        with patch("app.translate.urllib.request.urlopen", return_value=FakeResp()):
            with self.assertRaises(TranslationError):
                translate_text("Hello\n\nWorld", "es")

    def test_translate_paragraphs_reports_progress_0_to_1(self) -> None:
        payload = json.dumps([["Hola", "Mundo"]]).encode("utf-8")

        class FakeResp:
            def __enter__(self) -> FakeResp:
                return self

            def __exit__(self, *args: object) -> None:
                return None

            def read(self) -> bytes:
                return payload

        seen: list[float] = []
        with patch("app.translate.urllib.request.urlopen", return_value=FakeResp()):
            out = translate_paragraphs(
                ["Hello", "World"],
                "es",
                on_progress=seen.append,
            )
        self.assertEqual(out, ["Hola", "Mundo"])
        self.assertTrue(seen)
        self.assertTrue(all(0.0 <= value <= 1.0 for value in seen))
        self.assertEqual(seen[-1], 1.0)
        self.assertEqual(seen, sorted(seen))


if __name__ == "__main__":
    unittest.main()
