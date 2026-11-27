"""ASS caption + style helpers for YouTube export."""

from __future__ import annotations

import unittest

from app.caption_style import (
    DEFAULT_STYLE,
    ass_override_color,
    normalize_style,
    parse_css_color,
)
from app.video_render import build_ass, offset_marks


class CaptionStyleTests(unittest.TestCase):
    def test_normalize_defaults(self) -> None:
        style = normalize_style(None)
        self.assertEqual(style["width"], 1920)
        self.assertEqual(style["height"], 1080)
        self.assertEqual(style["verticalAlign"], DEFAULT_STYLE["verticalAlign"])

    def test_normalize_rejects_bad_align(self) -> None:
        with self.assertRaises(ValueError):
            normalize_style({"verticalAlign": "left"})

    def test_parse_hex_and_rgba(self) -> None:
        self.assertEqual(parse_css_color("#ff0000"), (255, 0, 0, 255))
        self.assertEqual(parse_css_color("rgba(1, 2, 3, 0.5)")[0:3], (1, 2, 3))
        self.assertTrue(ass_override_color("#00ff00").startswith("&H"))


class AssBuildTests(unittest.TestCase):
    def test_offset_marks(self) -> None:
        timeline = {
            "marks": [
                {"part": 0, "start": 0.1, "end": 0.4, "charStart": 0, "charEnd": 5},
            ]
        }
        marks = offset_marks(timeline, 10.0)
        self.assertEqual(marks[0]["start"], 10.1)
        self.assertEqual(marks[0]["end"], 10.4)

    def test_build_ass_contains_dialogue(self) -> None:
        chapters = [
            {
                "text": "Hello world",
                "offset": 0.0,
                "timeline": {
                    "granularity": "word",
                    "parts": [{"start": 0.0, "end": 1.0}],
                    "marks": [
                        {
                            "part": 0,
                            "start": 0.0,
                            "end": 0.5,
                            "charStart": 0,
                            "charEnd": 5,
                        },
                        {
                            "part": 0,
                            "start": 0.5,
                            "end": 1.0,
                            "charStart": 6,
                            "charEnd": 11,
                        },
                    ],
                },
            }
        ]
        ass = build_ass(chapters=chapters, style=DEFAULT_STYLE)
        self.assertIn("[Events]", ass)
        self.assertIn("Dialogue:", ass)
        self.assertIn("Hello", ass)
        self.assertIn("PlayResX: 1920", ass)


if __name__ == "__main__":
    unittest.main()
