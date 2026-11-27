"""YouTube Data API OAuth (installed app / loopback) for the local helper."""

from __future__ import annotations

import json
import os
import threading
from pathlib import Path
from typing import Any

from app.paths import data_dir

SCOPES = ["https://www.googleapis.com/auth/youtube.upload"]
TOKEN_FILE = "youtube-token.json"
CLIENT_FILE = "youtube-oauth-client.json"

_lock = threading.Lock()
_auth_thread: threading.Thread | None = None
_auth_state: dict[str, Any] = {
    "status": "idle",  # idle | waiting | connected | error
    "auth_url": None,
    "error": None,
    "channel_title": None,
}


def _token_path() -> Path:
    return data_dir() / TOKEN_FILE


def _client_path() -> Path:
    return data_dir() / CLIENT_FILE


def _client_config() -> dict[str, Any] | None:
    """Load OAuth client from env or data-dir JSON."""
    client_id = os.environ.get("YOUTUBE_CLIENT_ID", "").strip()
    client_secret = os.environ.get("YOUTUBE_CLIENT_SECRET", "").strip()
    if client_id and client_secret:
        return {
            "installed": {
                "client_id": client_id,
                "client_secret": client_secret,
                "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                "token_uri": "https://oauth2.googleapis.com/token",
                "redirect_uris": ["http://127.0.0.1"],
            }
        }
    path = _client_path()
    if path.is_file():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return None
        if isinstance(data, dict) and (
            "installed" in data or "web" in data
        ):
            return data
    return None


def credentials_configured() -> bool:
    return _client_config() is not None


def _load_credentials() -> Any | None:
    try:
        from google.auth.transport.requests import Request
        from google.oauth2.credentials import Credentials
    except ImportError as exc:
        raise RuntimeError(
            "google-auth packages missing. Install helper requirements."
        ) from exc

    path = _token_path()
    if not path.is_file():
        return None
    try:
        creds = Credentials.from_authorized_user_file(str(path), SCOPES)
    except (OSError, ValueError):
        return None
    if creds and creds.expired and creds.refresh_token:
        try:
            creds.refresh(Request())
            _save_credentials(creds)
        except Exception:
            return None
    if creds and creds.valid:
        return creds
    return None


def _save_credentials(creds: Any) -> None:
    data_dir().mkdir(parents=True, exist_ok=True)
    _token_path().write_text(creds.to_json(), encoding="utf-8")


def is_connected() -> bool:
    try:
        return _load_credentials() is not None
    except RuntimeError:
        return False


def auth_status() -> dict[str, Any]:
    with _lock:
        state = dict(_auth_state)
    connected = is_connected()
    return {
        "configured": credentials_configured(),
        "connected": connected,
        "status": "connected" if connected else state["status"],
        "auth_url": state.get("auth_url"),
        "error": state.get("error"),
        "channel_title": state.get("channel_title") if connected else None,
        "hint": (
            None
            if credentials_configured()
            else (
                "Set YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET, "
                f"or place {CLIENT_FILE} in the helper data directory."
            )
        ),
    }


def disconnect() -> None:
    path = _token_path()
    if path.is_file():
        try:
            path.unlink()
        except OSError:
            pass
    with _lock:
        _auth_state.update(
            {
                "status": "idle",
                "auth_url": None,
                "error": None,
                "channel_title": None,
            }
        )


def get_credentials() -> Any:
    creds = _load_credentials()
    if creds is None:
        raise RuntimeError("YouTube is not connected. Connect YouTube first.")
    return creds


def _fetch_channel_title(creds: Any) -> str | None:
    try:
        from googleapiclient.discovery import build
    except ImportError:
        return None
    try:
        youtube = build("youtube", "v3", credentials=creds, cache_discovery=False)
        resp = youtube.channels().list(part="snippet", mine=True).execute()
        items = resp.get("items") or []
        if not items:
            return None
        return str(items[0].get("snippet", {}).get("title") or "") or None
    except Exception:
        return None


def start_auth() -> dict[str, Any]:
    """Start loopback OAuth in a background thread. Returns current status."""
    global _auth_thread

    if not credentials_configured():
        raise RuntimeError(
            "YouTube OAuth client not configured. "
            f"Set env vars or add {CLIENT_FILE}."
        )

    try:
        from google_auth_oauthlib.flow import InstalledAppFlow
    except ImportError as exc:
        raise RuntimeError(
            "google-auth-oauthlib missing. Install helper requirements."
        ) from exc

    with _lock:
        if _auth_thread is not None and _auth_thread.is_alive():
            return auth_status()
        _auth_state.update(
            {
                "status": "waiting",
                "auth_url": None,
                "error": None,
                "channel_title": None,
            }
        )

    def run() -> None:
        global _auth_thread
        try:
            config = _client_config()
            assert config is not None
            flow = InstalledAppFlow.from_client_config(config, SCOPES)
            # Capture authorization URL before run_local_server blocks.
            # InstalledAppFlow.run_local_server opens the browser itself.
            creds = flow.run_local_server(
                port=0,
                prompt="consent",
                open_browser=True,
                success_message=(
                    "YouTube connected for TTS Helper. You can close this tab."
                ),
            )
            _save_credentials(creds)
            title = _fetch_channel_title(creds)
            with _lock:
                _auth_state.update(
                    {
                        "status": "connected",
                        "auth_url": None,
                        "error": None,
                        "channel_title": title,
                    }
                )
        except Exception as exc:
            with _lock:
                _auth_state.update(
                    {
                        "status": "error",
                        "auth_url": None,
                        "error": str(exc),
                    }
                )
        finally:
            with _lock:
                _auth_thread = None

    thread = threading.Thread(target=run, name="youtube-oauth", daemon=True)
    with _lock:
        _auth_thread = thread
    thread.start()
    return auth_status()


def upload_video(
    *,
    file_path: Path,
    title: str,
    description: str,
    privacy_status: str = "unlisted",
    on_progress: Any | None = None,
) -> dict[str, str]:
    """Resumable upload. Returns {video_id, url}."""
    try:
        from googleapiclient.discovery import build
        from googleapiclient.http import MediaFileUpload
    except ImportError as exc:
        raise RuntimeError(
            "google-api-python-client missing. Install helper requirements."
        ) from exc

    creds = get_credentials()
    youtube = build("youtube", "v3", credentials=creds, cache_discovery=False)
    body = {
        "snippet": {
            "title": title[:100],
            "description": description or "",
            "categoryId": "22",
        },
        "status": {
            "privacyStatus": privacy_status,
            "selfDeclaredMadeForKids": False,
        },
    }
    media = MediaFileUpload(
        str(file_path),
        mimetype="video/mp4",
        resumable=True,
        chunksize=8 * 1024 * 1024,
    )
    request = youtube.videos().insert(
        part="snippet,status", body=body, media_body=media
    )
    response = None
    while response is None:
        status, response = request.next_chunk()
        if status and on_progress:
            # status.progress() is 0..1 for the upload portion.
            on_progress(float(status.progress()))
    video_id = str(response["id"])
    return {
        "video_id": video_id,
        "url": f"https://www.youtube.com/watch?v={video_id}",
    }
