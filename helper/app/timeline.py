"""Read-along timeline marks (ported from 2026/tts, single-language)."""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field
from typing import Any, Literal

Granularity = Literal["word", "sentence"]

# A sentence runs up to its end punctuation plus any closing quotes/brackets; the last one may lack punctuation.
_SENTENCE = re.compile(r"[^.!?。！？]*(?:[.!?。！？]+[\"'”’」』)\]]*|$)")


def split_sentences(text: str) -> list[tuple[int, int]]:
    """Character spans of the sentences in `text`, trimmed of surrounding whitespace."""
    spans: list[tuple[int, int]] = []
    for match in _SENTENCE.finditer(text):
        segment = match.group()
        stripped = segment.strip()
        if not stripped:
            continue
        start = match.start() + len(segment) - len(segment.lstrip())
        spans.append((start, start + len(stripped)))
    return spans


@dataclass
class Mark:
    part: int
    start: float
    end: float
    charStart: int | None
    charEnd: int | None
    side: str | None = None
    sentence: int | None = None


@dataclass
class PartSpan:
    start: float
    end: float


@dataclass
class Timeline:
    granularity: Granularity
    parts: list[PartSpan] = field(default_factory=list)
    marks: list[Mark] = field(default_factory=list)
    sentences: list[dict[str, Any]] = field(default_factory=list)

    def to_json(self) -> dict[str, Any]:
        marks: list[dict[str, Any]] = []
        for mark in self.marks:
            payload = {
                "part": mark.part,
                "start": round(mark.start, 3),
                "end": round(mark.end, 3),
                "charStart": mark.charStart,
                "charEnd": mark.charEnd,
            }
            if mark.side is not None:
                payload["side"] = mark.side
            if mark.sentence is not None:
                payload["sentence"] = mark.sentence
            marks.append(payload)
        out: dict[str, Any] = {
            "granularity": self.granularity,
            "parts": [
                {k: round(v, 3) for k, v in asdict(part).items()} for part in self.parts
            ],
            "marks": marks,
        }
        if self.sentences:
            out["sentences"] = self.sentences
        return out
