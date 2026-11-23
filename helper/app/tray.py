"""Tray + local HTTP server entry for the packaged (prod) helper."""

from __future__ import annotations

import threading

import uvicorn
from PIL import Image, ImageDraw
from pystray import Icon, Menu, MenuItem

from app.main import app
from app.meta import helper_version

HOST = "127.0.0.1"
PORT = 8000


def _tray_image() -> Image.Image:
    size = 64
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.ellipse((4, 4, size - 4, size - 4), fill=(16, 185, 129, 255))
    draw.rectangle((22, 18, 42, 46), fill=(15, 23, 42, 255))
    return image


def _run_server() -> None:
    # Pass app object (not import string) so PyInstaller frozen builds work.
    uvicorn.run(
        app,
        host=HOST,
        port=PORT,
        log_level="info",
        access_log=False,
    )


def run() -> None:
    server = threading.Thread(target=_run_server, name="helper-http", daemon=True)
    server.start()

    def on_quit(icon: Icon, _item: MenuItem) -> None:
        icon.stop()

    icon = Icon(
        name="tts-helper",
        title=f"TTS Helper {helper_version()}",
        icon=_tray_image(),
        menu=Menu(MenuItem("Quit", on_quit)),
    )
    icon.run()


if __name__ == "__main__":
    run()
