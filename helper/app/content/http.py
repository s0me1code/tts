"""HTTP GET for content adapters.

Uses curl_cffi Chrome TLS impersonation when available so Cloudflare-fronted
sources (e.g. Novel Archive) accept helper requests. Falls back to stdlib
urllib for environments without curl_cffi.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from typing import Any
from urllib.parse import urlparse

DEFAULT_UA = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

_IMPERSONATE = "chrome131"


class HttpError(RuntimeError):
    def __init__(self, message: str, *, status: int | None = None) -> None:
        super().__init__(message)
        self.status = status


def _referer_for(url: str) -> str:
    try:
        parsed = urlparse(url)
        if parsed.scheme and parsed.netloc:
            return f"{parsed.scheme}://{parsed.netloc}/"
    except Exception:  # noqa: BLE001
        pass
    return ""


def _browser_headers(url: str, accept: str) -> dict[str, str]:
    headers = {
        "User-Agent": DEFAULT_UA,
        "Accept": accept,
        "Accept-Language": "en-US,en;q=0.9",
    }
    referer = _referer_for(url)
    if referer:
        headers["Referer"] = referer
    return headers


def _http_get_curl_cffi(url: str, *, accept: str, timeout: float) -> bytes:
    from curl_cffi import requests

    try:
        response = requests.get(
            url,
            impersonate=_IMPERSONATE,
            timeout=timeout,
            headers=_browser_headers(url, accept),
            allow_redirects=True,
        )
    except Exception as exc:  # noqa: BLE001
        raise HttpError(f"request failed for {url}: {exc}") from exc
    if response.status_code >= 400:
        raise HttpError(
            f"HTTP {response.status_code} for {url}",
            status=int(response.status_code),
        )
    return response.content


def _http_get_urllib(url: str, *, accept: str, timeout: float) -> bytes:
    req = urllib.request.Request(
        url,
        headers=_browser_headers(url, accept),
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read()
    except urllib.error.HTTPError as exc:
        raise HttpError(f"HTTP {exc.code} for {url}", status=exc.code) from exc
    except urllib.error.URLError as exc:
        raise HttpError(f"request failed for {url}: {exc.reason}") from exc


def http_get(
    url: str,
    *,
    accept: str = "*/*",
    timeout: float = 30.0,
) -> bytes:
    try:
        import curl_cffi  # noqa: F401
    except ImportError:
        return _http_get_urllib(url, accept=accept, timeout=timeout)
    return _http_get_curl_cffi(url, accept=accept, timeout=timeout)


def http_get_json(url: str, *, timeout: float = 30.0) -> Any:
    raw = http_get(
        url,
        accept="application/json, text/plain, */*",
        timeout=timeout,
    )
    return json.loads(raw.decode("utf-8", errors="replace"))


def http_get_text(url: str, *, timeout: float = 30.0) -> str:
    raw = http_get(
        url,
        accept="text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
        timeout=timeout,
    )
    return raw.decode("utf-8", errors="replace")
