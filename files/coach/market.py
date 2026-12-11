"""warframe.market prices: best online orders, recent sale prices, whisper text and a sell suggestion.

Read-only public API (no account, no password). Trading itself happens in game: the coach copies the
whisper for you to paste in chat.
"""
import statistics
import threading
import time
import urllib.error
from urllib.parse import quote

from . import net

V2 = "https://api.warframe.market/v2"
V1 = "https://api.warframe.market/v1"
SITE = "https://warframe.market/items/"
_cache = {}
_lock = threading.Lock()
_asking = {}  # key -> a lock held while that answer is on its way: whoever asks the same meanwhile waits for it


def _cached(key, ttl, fn):
    """fn()'s answer, reused for ttl seconds; callers asking for the same thing at once share one request."""
    with _lock:
        hit = _cache.get(key)
        if hit and time.time() - hit[0] < ttl:
            return hit[1]
        gate = _asking.setdefault(key, threading.Lock())
    with gate:
        with _lock:  # it may have come in while this caller waited
            hit = _cache.get(key)
            if hit and time.time() - hit[0] < ttl:
                return hit[1]
        try:
            val = fn()
        finally:
            with _lock:
                _asking.pop(key, None)
        with _lock:
            now = time.time()
            _cache[key] = (now, val)
            if len(_cache) > 300:  # a long session looks up many items: forget what's older than the longest wait
                for k in [k for k, (t, _) in _cache.items() if now - t > 1800]:
                    del _cache[k]
    return val


def collection_version(name):
    """warframe.market's version hash of one of its lists ("items", "rivens"), from the small /v2/versions its docs
    give apps for exactly this: a cached list stays while the hash is the same. None when the answer has no hash."""
    data = _cached(("versions",), 600, lambda: net.get_json(f"{V2}/versions").get("data") or {})
    return (data.get("collections") or {}).get(name) or None


def headers(settings):
    return {"Platform": settings.get("platform", "pc"), "Language": "en",
            "Crossplay": "true" if settings.get("crossplay", True) else "false"}


def top_orders(slug, settings, rank=None):
    """Five best sell and buy orders from players who are online right now."""
    q = f"?rank={int(rank)}" if rank is not None else ""

    def fetch():
        data = net.get_json(f"{V2}/orders/item/{quote(slug)}/top{q}", headers(settings)).get("data") or {}
        return {side: [_order(o) for o in data.get(side) or []] for side in ("sell", "buy")}
    return _cached(("top", slug, rank, settings.get("platform"), settings.get("crossplay", True)), 60, fetch)


def _order(o):
    u = o.get("user") or {}
    return {"name": u.get("ingameName"), "status": u.get("status"), "rep": u.get("reputation"),
            "platinum": o.get("platinum"), "quantity": o.get("quantity"), "rank": o.get("rank"),
            "platform": u.get("platform"), "updated": o.get("updatedAt")}


def stats(slug, settings, rank=None):
    """Median sale price over the last 48 hours and 90 days, from warframe.market's closed-trade statistics."""
    def fetch():
        p = net.get_json(f"{V1}/items/{quote(slug)}/statistics", {"Platform": settings.get("platform", "pc")})
        return (p.get("payload") or {}).get("statistics_closed") or {}
    closed = _cached(("stats", slug, settings.get("platform")), 1800, fetch)

    def pick(rows):
        rows = [r for r in rows if rank is None or r.get("mod_rank") in (None, rank)]
        if rank is None and any(r.get("mod_rank") is not None for r in rows):
            low = min(r.get("mod_rank") or 0 for r in rows)
            rows = [r for r in rows if (r.get("mod_rank") or 0) == low]
        return rows
    h48, d90 = pick(closed.get("48hours") or []), pick(closed.get("90days") or [])
    return {"median48": _weighted_median(h48), "volume48": sum(r.get("volume") or 0 for r in h48),
            "median90": _weighted_median(d90), "volume90": sum(r.get("volume") or 0 for r in d90),
            "trend": [[r.get("datetime", "")[:10], r.get("median")] for r in d90[-30:]]}


def _weighted_median(rows):
    vals = []
    for r in rows:
        if r.get("median") is not None:
            vals += [r["median"]] * max(1, min(int(r.get("volume") or 1), 50))
    return round(statistics.median(vals)) if vals else None


# Every copy/paste message the app hands out is built here: warframe.market's own wording, which its terms (section 11)
# ask apps to keep, ending with this tag naming the app, as the site's developers asked (2026-12-12).
WHISPER_TAG = "(warframe.market via TheTennoCollective)"


def whisper(name, item, price, buying=True, rank=None):
    """The site's whisper to a player selling (buying=True) or buying an item, tagged with the app's name."""
    label = f"{item} (rank {rank})" if rank is not None else item
    verb = "buy" if buying else "sell"
    return f'/w {name} Hi! I want to {verb}: "{label}" for {price} platinum. {WHISPER_TAG}'


def contract_whisper(name):
    """The site's whisper to a riven's seller: only a greeting (the riven's page holds the rest), tagged."""
    return f"/w {name} Hi! {WHISPER_TAG}"


def suggest(top, st):
    """A plain-words sell plan: who pays the most right now, and what to list at."""
    ingame = lambda orders: [o for o in orders if o["status"] == "ingame"] or orders
    sells, buys = ingame(top.get("sell") or []), ingame(top.get("buy") or [])
    low_sell = min((o["platinum"] for o in sells), default=None)
    high_buy = max((o["platinum"] for o in buys), default=None)
    med = st.get("median48") or st.get("median90")
    if high_buy is not None and low_sell is not None and high_buy >= low_sell:
        return {"list": high_buy, "instant": high_buy,
                "text": f"A buyer pays {high_buy}p right now, as much as the cheapest seller asks: whisper the buyer."}
    if low_sell is None and med is None:
        if high_buy is not None:
            return {"list": high_buy, "instant": high_buy, "text": f"No sellers online; a buyer offers {high_buy}p."}
        return {"list": None, "text": "No recent trades. Check the item page before listing."}
    target = med if med is not None else low_sell
    if low_sell is not None:
        target = min(target, low_sell)
    if high_buy is not None:
        target = max(target, high_buy + 1)
    bits = []
    if low_sell is not None:
        bits.append(f"cheapest seller online: {low_sell}p")
    if med is not None:
        bits.append(f"sold for ~{med}p lately")
    if high_buy is not None:
        bits.append(f"best buyer offer: {high_buy}p")
    return {"list": target, "instant": high_buy, "text": f"List at {target}p (" + ", ".join(bits) + ")."}


def item_report(slug, name, settings, rank=None):
    try:
        top = top_orders(slug, settings, rank)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return {"error": "warframe.market doesn't list this item."}
        raise
    try:
        st = stats(slug, settings, rank)
    except (urllib.error.URLError, OSError, ValueError):  # the history is extra: show today's prices without it
        st = {"median48": None, "volume48": 0, "median90": None, "volume90": 0, "trend": []}
    rep = {"slug": slug, "name": name, "url": SITE + slug, "top": top, "stats": st, "plan": suggest(top, st)}
    for side, buying in (("sell", True), ("buy", False)):
        for o in rep["top"][side]:
            o["whisper"] = whisper(o["name"], name, o["platinum"], buying, rank)
    return rep


def lowest_price(slug, settings, rank=None):
    """Cheapest in-game seller, else the 48 h median: used for relic values and the watchlist."""
    try:
        top = top_orders(slug, settings, rank)
        sells = [o["platinum"] for o in top["sell"] if o["status"] == "ingame"] or [o["platinum"] for o in top["sell"]]
        if sells:
            return min(sells)
        return stats(slug, settings, rank).get("median48")
    except (urllib.error.URLError, OSError, ValueError):
        return None
