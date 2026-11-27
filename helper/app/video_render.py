"""ffmpeg stitch + ASS caption burn-in for YouTube exports."""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path
from typing import Any, Callable

from app.caption_style import (
    ass_color,
    ass_override_color,
    ffmpeg_color,
    normalize_style,
)


class VideoRenderError(Exception):
    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


def require_ffmpeg() -> str:
    path = shutil.which("ffmpeg")
    if not path:
        raise VideoRenderError(
            "ffmpeg not found. Install ffmpeg and ensure it is on PATH."
        )
    return path


def audio_duration_seconds(path: Path) -> float:
    """Duration via ffprobe (works for WAV without soundfile)."""
    ffprobe = shutil.which("ffprobe") or shutil.which("ffmpeg")
    if not ffprobe:
        raise VideoRenderError("ffprobe/ffmpeg not found")
    # Prefer ffprobe; if only ffmpeg exists, still try ffprobe name nearby.
    probe = shutil.which("ffprobe")
    if probe is None:
        raise VideoRenderError(
            "ffprobe not found. Install ffmpeg (includes ffprobe)."
        )
    result = subprocess.run(
        [
            probe,
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if result.returncode != 0:
        raise VideoRenderError(
            f"ffprobe failed for {path.name}: {result.stderr.strip() or result.stdout.strip()}"
        )
    try:
        return float(result.stdout.strip())
    except ValueError as exc:
        raise VideoRenderError(f"invalid duration for {path.name}") from exc


def _ass_escape(text: str) -> str:
    return (
        text.replace("\\", "\\\\")
        .replace("{", "\\{")
        .replace("}", "\\}")
        .replace("\n", "\\N")
    )


def _format_ass_time(seconds: float) -> str:
    if seconds < 0:
        seconds = 0.0
    cs = int(round(seconds * 100))
    h, rem = divmod(cs, 360000)
    m, rem = divmod(rem, 6000)
    s, cs = divmod(rem, 100)
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def offset_marks(
    timeline: dict[str, Any], offset: float
) -> list[dict[str, Any]]:
    marks = timeline.get("marks")
    if not isinstance(marks, list):
        return []
    out: list[dict[str, Any]] = []
    for mark in marks:
        if not isinstance(mark, dict):
            continue
        start = mark.get("start")
        end = mark.get("end")
        if not isinstance(start, (int, float)) or not isinstance(end, (int, float)):
            continue
        out.append(
            {
                **mark,
                "start": float(start) + offset,
                "end": float(end) + offset,
            }
        )
    return out


def build_ass(
    *,
    chapters: list[dict[str, Any]],
    style: dict[str, Any],
) -> str:
    """
    chapters: [{text, timeline, offset}] where timeline is raw JSON dict.
    One Dialogue event per mark: full part text with active span highlighted.
    """
    style = normalize_style(style)
    width = int(style["width"])
    height = int(style["height"])
    font_size = int(style["fontSize"])
    pad = int(style["boxPadding"])
    max_w = int(width * float(style["maxWidthFraction"]))
    margin_l = max(0, (width - max_w) // 2)
    margin_r = margin_l
    align = style["verticalAlign"]
    if align == "top":
        alignment = 8  # top-center
        margin_v = pad
    elif align == "bottom":
        alignment = 2  # bottom-center
        margin_v = pad
    else:
        alignment = 5  # middle-center
        margin_v = 0

    primary = ass_color(style["textColor"])
    secondary = ass_color(style["highlightColor"])
    back = ass_color(style["boxColor"])
    # Outline unused; BorderStyle=3 = opaque box.
    outline = "&H00000000"

    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {width}
PlayResY: {height}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,{font_size},{primary},{secondary},{outline},{back},0,0,0,0,100,100,0,0,3,0,0,{alignment},{margin_l},{margin_r},{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""

    lines: list[str] = [header]
    for chapter in chapters:
        text = str(chapter.get("text") or "")
        timeline = chapter.get("timeline") or {}
        offset = float(chapter.get("offset") or 0)
        marks = offset_marks(timeline if isinstance(timeline, dict) else {}, offset)
        parts = timeline.get("parts") if isinstance(timeline, dict) else None
        if not isinstance(parts, list):
            parts = []

        # Group marks by part for split rendering.
        by_part: dict[int, list[dict[str, Any]]] = {}
        for mark in marks:
            part = int(mark.get("part") or 0)
            by_part.setdefault(part, []).append(mark)

        for part_idx, part_marks in by_part.items():
            part_marks = sorted(part_marks, key=lambda m: float(m["start"]))
            for i, mark in enumerate(part_marks):
                start = float(mark["start"])
                # Hold until next mark in part, else mark.end.
                if i + 1 < len(part_marks):
                    end = float(part_marks[i + 1]["start"])
                else:
                    end = float(mark["end"])
                    if isinstance(parts, list) and 0 <= part_idx < len(parts):
                        part = parts[part_idx]
                        if isinstance(part, dict) and isinstance(
                            part.get("end"), (int, float)
                        ):
                            end = max(end, float(part["end"]) + offset)
                if end <= start:
                    end = start + 0.05

                char_start = mark.get("charStart")
                char_end = mark.get("charEnd")
                if (
                    isinstance(char_start, int)
                    and isinstance(char_end, int)
                    and 0 <= char_start < char_end <= len(text)
                ):
                    before = _ass_escape(text[0:char_start])
                    active = _ass_escape(text[char_start:char_end])
                    after = _ass_escape(text[char_end:])
                    body = (
                        f"{before}"
                        f"{{\\c{ass_override_color(style['highlightColor'])}}}"
                        f"{active}"
                        f"{{\\c{ass_override_color(style['textColor'])}}}"
                        f"{after}"
                    )
                else:
                    body = _ass_escape(text)

                lines.append(
                    "Dialogue: 0,"
                    f"{_format_ass_time(start)},{_format_ass_time(end)},"
                    f"Default,,0,0,0,,{body}"
                )

    return "\n".join(lines) + "\n"


def render_caption_video(
    *,
    chapters: list[dict[str, Any]],
    style: dict[str, Any],
    work_dir: Path,
    outfile: Path,
    should_cancel: Callable[[], bool] | None = None,
    on_progress: Callable[[float], None] | None = None,
) -> Path:
    """
    chapters: [{audio_path: str, text: str, timeline: dict}]
    Writes MP4 to outfile.
    """
    ffmpeg = require_ffmpeg()
    style = normalize_style(style)
    work_dir.mkdir(parents=True, exist_ok=True)
    outfile.parent.mkdir(parents=True, exist_ok=True)

    if not chapters:
        raise VideoRenderError("no chapters to render")

    resolved: list[dict[str, Any]] = []
    offset = 0.0
    audio_paths: list[Path] = []
    for chapter in chapters:
        raw_path = chapter.get("audio_path")
        if not isinstance(raw_path, str) or not raw_path:
            raise VideoRenderError("chapter missing audio_path")
        path = Path(raw_path)
        if not path.is_file():
            raise VideoRenderError(f"audio not found: {path.name}")
        duration = audio_duration_seconds(path)
        audio_paths.append(path)
        resolved.append(
            {
                "text": chapter.get("text") or "",
                "timeline": chapter.get("timeline") or {},
                "offset": offset,
            }
        )
        offset += duration

    total_duration = offset
    if total_duration <= 0:
        raise VideoRenderError("total duration is zero")

    if on_progress:
        on_progress(0.05)
    if should_cancel and should_cancel():
        raise VideoRenderError("cancelled")

    # Concat audio via demuxer.
    list_file = work_dir / "concat.txt"
    lines = []
    for path in audio_paths:
        # ffmpeg concat demuxer needs escaped single quotes in paths.
        escaped = str(path.resolve()).replace("'", "'\\''")
        lines.append(f"file '{escaped}'")
    list_file.write_text("\n".join(lines) + "\n", encoding="utf-8")

    concat_wav = work_dir / "stitched.wav"
    concat_cmd = [
        ffmpeg,
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        str(list_file),
        "-c",
        "copy",
        str(concat_wav),
    ]
    result = subprocess.run(concat_cmd, capture_output=True, text=True, check=False)
    if result.returncode != 0:
        # Some WAVs may not concat with -c copy; re-encode.
        concat_cmd = [
            ffmpeg,
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(list_file),
            "-acodec",
            "pcm_s16le",
            str(concat_wav),
        ]
        result = subprocess.run(
            concat_cmd, capture_output=True, text=True, check=False
        )
        if result.returncode != 0:
            raise VideoRenderError(
                f"audio concat failed: {result.stderr.strip()[-500:]}"
            )

    if on_progress:
        on_progress(0.25)
    if should_cancel and should_cancel():
        raise VideoRenderError("cancelled")

    ass_path = work_dir / "captions.ass"
    ass_path.write_text(build_ass(chapters=resolved, style=style), encoding="utf-8")

    bg = ffmpeg_color(style["backgroundColor"])
    width = int(style["width"])
    height = int(style["height"])
    # Escape ASS path for ffmpeg filter (Windows + special chars).
    ass_filter_path = (
        str(ass_path.resolve())
        .replace("\\", "/")
        .replace(":", "\\:")
        .replace("'", "\\'")
    )

    encode_cmd = [
        ffmpeg,
        "-y",
        "-f",
        "lavfi",
        "-i",
        f"color=c={bg}:s={width}x{height}:d={total_duration:.3f}:r=30",
        "-i",
        str(concat_wav),
        "-vf",
        f"ass='{ass_filter_path}'",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-shortest",
        "-movflags",
        "+faststart",
        str(outfile),
    ]
    result = subprocess.run(encode_cmd, capture_output=True, text=True, check=False)
    if result.returncode != 0:
        raise VideoRenderError(
            f"video encode failed: {result.stderr.strip()[-800:]}"
        )

    if on_progress:
        on_progress(0.85)
    if not outfile.is_file():
        raise VideoRenderError("encode produced no file")
    return outfile


def style_to_json(style: dict[str, Any]) -> str:
    return json.dumps(normalize_style(style), separators=(",", ":"))
