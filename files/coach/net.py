"""Small HTTP helpers: JSON downloads with a disk cache and per-host rate limits."""
import json
import threading
import time
import urllib.error
import urllib.request
from urllib.parse import urlparse

from . import store

UA = "WarframeCoach/1.0 (desktop helper)"
# warframe.market asks for at most 3 requests a second.
_MIN_GAP = {"api.warframe.market": 0.36}
_last = {}
_gap_lock = threading.Lock()


def _wait_turn(host):
    gap = _MIN_GAP.get(host)
    if not gap:
        return
    with _gap_lock:
        now = time.monotonic()
        wait = _last.get(host, 0) + gap - now
        if wait > 0:
            time.sleep(wait)
        _last[host] = time.monotonic()


def get_bytes(url, headers=None, timeout=25):
    _wait_turn(urlparse(url).hostname)
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "identity", **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        e.close()  # the error still carries its status code
        raise


def get_json(url, headers=None, timeout=25):
    # DE's export files can hold raw control characters inside strings.
    return json.loads(get_bytes(url, headers, timeout).decode("utf-8", "replace"), strict=False)


def cached_json(url, name, max_age, headers=None):
    """Return (data, fetched_at). Uses the cache while fresh; falls back to a stale copy if the download fails."""
    path = store.CACHE / name
    try:
        age = time.time() - path.stat().st_mtime
    except OSError:
        age = None
    if age is not None and age < max_age:
        try:
            return json.loads(path.read_text("utf-8"), strict=False), path.stat().st_mtime
        except ValueError:
            pass
    try:
        raw = get_bytes(url, headers, timeout=60)
        data = json.loads(raw.decode("utf-8", "replace"), strict=False)
        store.ensure_dirs()
        tmp = path.with_name(name + ".tmp")
        tmp.write_bytes(raw)
        tmp.replace(path)
        return data, time.time()
    except (OSError, ValueError, urllib.error.URLError) as e:
        if age is not None:
            store.log_error(f"download failed, using cached {name}: {e}")
            return json.loads(path.read_text("utf-8"), strict=False), path.stat().st_mtime
        raise
