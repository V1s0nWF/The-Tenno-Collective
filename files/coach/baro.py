"""Baro Ki'Teer: how often he brings each item (db/baro.json, made by tools/baro.py from the wiki), and which of the
player's saved builds needs what he's selling. The wiki records every PC visit from 2023 on, so rarity counts visits
from then: Rare is at most once since 2023, Uncommon 2 to 4 times, Common 5 or more; New is never before; Always is
his permanent stock.
"""
import datetime as dt
import re

COMPLETE_FROM = "2023-01-01"
# In his stock every visit, so the wiki gives them no dates: "He will always have a Sands of Inaros blueprint, a Baro
# Void-Signal, and a Void Surplus" (Baro Ki'Teer page), Fae Path Ephemera "permanently available" (checked 2026-12-12)
ALWAYS = {"sands of inaros blueprint", "baro void signal", "void surplus", "fae path ephemera"}


def _key(name):
    return re.sub(r"[^a-z0-9]+", " ", (name or "").lower()).strip()


# The world state names some items differently from the wiki ("Elixis Tiberon" is the wiki's "Tiberon Elixis Skin"):
# compare their telling words, with these left out or swapped
FILLER = {"item", "items", "prop", "liset", "deco", "baro", "ki", "teer", "of", "the", "a", "intact", "faction"}
SAME = {"song": "music", "decoration": "deco"}


def _words(name):
    return {SAME.get(w, w) for w in _key(name).split()} - FILLER


def index(data):
    return {_key(n): dict(x, name=n) for n, x in (data or {}).get("items", {}).items()}


def find(idx, name):
    """The wiki's record for an item in Baro's stock: same name, or the one wiki name holding all its telling words."""
    x = idx.get(_key(name)) or idx.get(_key(re.sub(r"\s*\((?:Intact|Exceptional|Flawless|Radiant)\)$", "", name or "")))
    if x:
        return x
    want = _words(name)
    if not want or not any(len(w) >= 4 for w in want):
        return None
    hits = [v for k, v in idx.items() if want <= _words(k)]
    return hits[0] if len(hits) == 1 else None


def names(idx, stock, today):
    """{stock name: wiki name} for Baro's stock. The world state gives some items raw names ('Plushy Loid' is the
    wiki's 'Loid Floof', 'Baro Treasure Box' its 'Void Surplus'): those pair by price with the one item of this visit
    (or of his permanent stock) that nothing else matched."""
    out = {it["item"]: x["name"] for it in stock if (x := find(idx, it["item"]))}
    left = [x for x in idx.values()
            if (today in x.get("pc", []) or _key(x["name"]) in ALWAYS) and x["name"] not in out.values()]
    price = lambda r: (r.get("ducats") or 0, r.get("credits") or 0)  # noqa: E731
    for it in stock:
        hits = [x for x in left if price(x) == price(it)]
        if it["item"] not in out and len(hits) == 1:
            out[it["item"]] = hits[0]["name"]
            left.remove(hits[0])
    return out


def history(idx, name, today):
    """How often Baro brought `name` to PC before the visit that started on `today` (YYYY-MM-DD)."""
    x = find(idx, name)
    if not x:
        return None
    if _key(x["name"]) in ALWAYS:
        return {"label": "Always", "times": None, "last": None, "gap": None, "type": x.get("type")}
    before = [d for d in x["pc"] if d < today]
    recent = [d for d in before if d >= COMPLETE_FROM]
    last = before[-1] if before else None
    if not before and not any(d < today for d in x.get("tennocon") or []):
        label = "New"
    elif len(recent) <= 1:
        label = "Rare"
    elif len(recent) <= 4:
        label = "Uncommon"
    else:
        label = "Common"
    gap = (dt.date.fromisoformat(today) - dt.date.fromisoformat(last)).days // 14 if last else None
    return {"label": label, "times": len(recent), "last": last, "gap": gap, "type": x.get("type")}


def for_builds(item, builds, have, cheaper):
    """The saved builds that use `item` but don't have it yet, and the ones it upgrades (Primed Heated Charge where a
    build runs Heated Charge). `have` holds lower-case names the player already has (equipped in their last mission)."""
    low = item.lower()
    if low in have:
        return []
    base = (cheaper(item) or "").lower()
    out = []
    for b in builds:
        parts = [b.get("item", "")] + (b.get("mods") or []) + (b.get("arcanes") or [])
        lows = {p.lower() for p in parts}
        if low in lows and item not in (b.get("have") or []):
            out.append({"id": b["id"], "build": b["name"], "kind": "missing"})
        elif base and base in lows:
            out.append({"id": b["id"], "build": b["name"], "kind": "upgrade", "replaces": cheaper(item)})
    return out
