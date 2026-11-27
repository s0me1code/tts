"""Shared caption style contract for YouTube export preview + burn-in."""

from __future__ import annotations

from typing import Any, Literal

VerticalAlign = Literal["top", "center", "bottom"]

DEFAULT_STYLE: dict[str, Any] = {
    "width": 1920,
    "height": 1080,
    "backgroundColor": "#0f172a",
    "textColor": "#e2e8f0",
    "highlightColor": "#38bdf8",
    "boxColor": "rgba(15, 23, 42, 0.72)",
    "boxPadding": 48,
    "verticalAlign": "center",
    "maxWidthFraction": 0.8,
    "fontSize": 56,
}


def normalize_style(raw: Any) -> dict[str, Any]:
    """Merge user style onto defaults; raise ValueError on bad fields."""
    if raw is None:
        return dict(DEFAULT_STYLE)
    if not isinstance(raw, dict):
        raise ValueError("style must be an object")
    out = dict(DEFAULT_STYLE)
    for key, value in raw.items():
        if key not in DEFAULT_STYLE:
            continue
        out[key] = value

    for int_key in ("width", "height", "boxPadding", "fontSize"):
        if not isinstance(out[int_key], (int, float)) or int(out[int_key]) <= 0:
            raise ValueError(f"style.{int_key} must be a positive number")
        out[int_key] = int(out[int_key])

    if out["width"] != 1920 or out["height"] != 1080:
        # v1 locks aspect; coerce to fixed frame.
        out["width"] = 1920
        out["height"] = 1080

    for color_key in (
        "backgroundColor",
        "textColor",
        "highlightColor",
        "boxColor",
    ):
        if not isinstance(out[color_key], str) or not out[color_key].strip():
            raise ValueError(f"style.{color_key} must be a non-empty string")
        out[color_key] = out[color_key].strip()

    align = out["verticalAlign"]
    if align not in ("top", "center", "bottom"):
        raise ValueError("style.verticalAlign must be top, center, or bottom")

    frac = out["maxWidthFraction"]
    if not isinstance(frac, (int, float)) or not (0.2 <= float(frac) <= 1.0):
        raise ValueError("style.maxWidthFraction must be between 0.2 and 1")
    out["maxWidthFraction"] = float(frac)

    return out


def parse_css_color(value: str) -> tuple[int, int, int, int]:
    """Return (r, g, b, a 0-255) from #rgb/#rrggbb/#rrggbbaa or rgba()."""
    s = value.strip()
    if s.startswith("#"):
        hex_part = s[1:]
        if len(hex_part) == 3:
            hex_part = "".join(c * 2 for c in hex_part)
        if len(hex_part) == 6:
            r = int(hex_part[0:2], 16)
            g = int(hex_part[2:4], 16)
            b = int(hex_part[4:6], 16)
            return r, g, b, 255
        if len(hex_part) == 8:
            r = int(hex_part[0:2], 16)
            g = int(hex_part[2:4], 16)
            b = int(hex_part[4:6], 16)
            a = int(hex_part[6:8], 16)
            return r, g, b, a
        raise ValueError(f"invalid hex color: {value}")
    lower = s.lower()
    if lower.startswith("rgba(") and lower.endswith(")"):
        parts = [p.strip() for p in s[5:-1].split(",")]
        if len(parts) != 4:
            raise ValueError(f"invalid rgba color: {value}")
        r, g, b = (int(float(parts[i])) for i in range(3))
        a = int(round(float(parts[3]) * 255))
        return r, g, b, max(0, min(255, a))
    if lower.startswith("rgb(") and lower.endswith(")"):
        parts = [p.strip() for p in s[4:-1].split(",")]
        if len(parts) != 3:
            raise ValueError(f"invalid rgb color: {value}")
        r, g, b = (int(float(parts[i])) for i in range(3))
        return r, g, b, 255
    raise ValueError(f"unsupported color: {value}")


def ass_color(value: str) -> str:
    """ASS style colour &HAABBGGRR."""
    r, g, b, a = parse_css_color(value)
    # ASS alpha is inverted: 00 = opaque, FF = transparent.
    ass_a = 255 - a
    return f"&H{ass_a:02X}{b:02X}{g:02X}{r:02X}"


def ass_override_color(value: str) -> str:
    """Inline \\c override &HBBGGRR& (no alpha)."""
    r, g, b, _a = parse_css_color(value)
    return f"&H{b:02X}{g:02X}{r:02X}&"


def ffmpeg_color(value: str) -> str:
    """ffmpeg color= filter value (0xRRGGBB)."""
    r, g, b, _a = parse_css_color(value)
    return f"0x{r:02X}{g:02X}{b:02X}"
