"""Riven helper: grade a riven's rolls with the wiki's formula and price it from warframe.market's riven auctions.

Grading (db/rivens.json, made by tools/rivens.py from the wiki): a trait's value is b x 10 x (rank + 1) x 1.2 x L x W,
with W between 0.9 and 1.1 (u = 0 to 1), so a shown value gives away its roll quality u = (W - 0.9) / 0.2. A negative
trait is better the smaller it is, so its quality is 1 - u. "Better than X% of rolls" assumes every value in a trait's
range is equally likely, which is what the formula's u describes.
Prices: warframe.market's riven auctions, the asking prices of direct sales (up to 100 per search, kept 15 minutes,
at most 10 searches a minute as warframe.market's terms ask).
"""
import math
import statistics
import threading
import time
from collections import Counter, deque
from urllib.parse import urlencode

from . import gamedata, market, net

V1 = "https://api.warframe.market/v1"
V2 = "https://api.warframe.market/v2"
COLUMN = {"kitgun": "pistol", "zaw": "melee"}  # warframe.market's riven types -> the wiki's columns
LABELS = ((0.95, "Perfect"), (0.75, "Great"), (0.5, "Good"), (0.25, "Fair"), (0.0, "Low"))
TOP_PRICE = 30000  # higher asks are "make an offer" placeholders (88888, 100000), not prices
# each cycle's cost (wiki); a locked trait doubles it
KUVA = (900, 1000, 1200, 1400, 1700, 2000, 2350, 2750, 3150, 3500)
WFCD_CAT = {"rifle": "Primary", "shotgun": "Primary", "pistol": "Secondary", "melee": "Melee", "archgun": "Arch-Gun"}
_split = {}  # WFCD category -> (fetched at, {weapon name: damage split})


def label(q):
    return next(name for floor, name in LABELS if q >= floor)


def better_than(qualities):
    """Share of possible rolls whose qualities add up to less than these (sum of k even rolls: Irwin-Hall)."""
    k, s = len(qualities), sum(qualities)
    if not k:
        return None
    return min(1.0, max(0.0, sum((-1) ** j * math.comb(k, j) * (s - j) ** k for j in range(int(s) + 1))
                             / math.factorial(k)))


def _to_v(shown, value, sign):
    """The game's internal value from what the riven shows. Signs are taken from the trait, not from what was typed."""
    value = abs(float(value))
    if shown == "multiply":  # faction damage shows x1.46 (bonus) or x0.59 (curse); "46" or "-41" (as percent) work too
        v = value / 100 if value > 3 else abs(value - 1)
    elif shown == "absolute":
        v = value
    else:
        v = value / 100
    return v * sign


def _shown(shown, v):
    if shown == "multiply":
        return round(1 + v, 2)
    if shown == "absolute":
        return round(v, 2)
    if shown == "negpercent":
        return round(-100 * v, 1)
    return round(100 * v, 1)


def grade(data, rtype, rank, traits):
    """Each trait's roll quality, the range it could have rolled in, and the riven's overall grade."""
    col = COLUMN.get(rtype, rtype)
    pos = [t for t in traits if t.get("positive", True)]
    neg = [t for t in traits if not t.get("positive", True)]
    if not 2 <= len(pos) <= 3 or len(neg) > 1:
        return {"error": "A riven has 2 or 3 positive traits and at most 1 negative one."}
    rank = max(0, min(8, int(rank)))
    mult = data["multipliers"][f"{len(pos)}-{len(neg)}"]
    out, errors = [], []
    for t in traits:
        a = data["attributes"].get(t["slug"])
        b = (a or {}).get("b", {}).get(col)
        if b is None:
            errors.append(f"{t.get('name') or t['slug']} can't roll on a {rtype} riven.")
            continue
        positive = t.get("positive", True)
        if positive and a.get("never_bonus"):  # the wiki: Chance to Gain Combo Count only ever rolls as a curse
            errors.append(f"{t.get('name') or a['wiki']} only rolls as a negative trait: check which side it's on.")
            continue
        expect = b * 10 * (rank + 1) * data["_about"]["disposition"] * (mult[0] if positive else mult[1])
        sign = 1 if expect > 0 else -1
        v = _to_v(a["shown"], t["value"], sign)
        u = (v / expect - 0.9) / 0.2
        step = 0.005 if a["shown"] == "multiply" else 0.05  # the game rounds what it shows
        tol = step / max(abs(_shown(a["shown"], expect) - _shown(a["shown"], 0)), 1e-9) / 0.2 + 0.005
        lo, hi = _shown(a["shown"], expect * 0.9), _shown(a["shown"], expect * 1.1)
        row = {"slug": t["slug"], "positive": positive, "value": t["value"], "u": round(min(max(u, 0), 1), 3),
               "quality": round(min(max(u if positive else 1 - u, 0), 1), 3), "spliced": a["spliced"],
               "range": [lo, hi], "best": hi if positive else lo, "unit": a["unit"], "shown": a["shown"]}
        if not -tol <= u <= 1 + tol:
            row["impossible"] = True
            errors.append(f"{t.get('name') or t['slug']} {t['value']} can't come from this riven (rank {rank}, "
                          f"{len(pos)} positive{'s' if len(pos) > 1 else ''}{' and a negative' if neg else ''}): it "
                          f"ranges from {lo} to {hi}. Check the value, the rank and how many traits it has.")
        out.append(row)
    qs = [r["quality"] for r in out if not r.get("impossible")]
    overall = round(sum(qs) / len(qs), 3) if qs else None
    return {"traits": out, "errors": errors, "quality": overall,
            "label": label(overall) if overall is not None else None,
            "better_than": round(better_than(qs), 3) if qs else None, "rank": rank}


def kuva(rolls):
    """What a riven's cycles have cost so far, and what the next one costs."""
    cost = lambda i: KUVA[min(i, len(KUVA) - 1)]  # noqa: E731
    return {"rolls": rolls, "spent": sum(cost(i) for i in range(rolls)), "next": cost(rolls),
            "next_locked": 2 * cost(rolls)}


def odds(data, col, pos, neg, lacks=()):
    """On average, how many cycles it takes to roll these traits. Assumes every layout (2 or 3 positives, with or
    without a curse) and every trait the weapon can roll are equally likely: DE hasn't published the weights."""
    attrs = data["attributes"]
    if any(attrs[s]["spliced"] for s in pos + [neg] if s):
        return None  # spliced traits come from the Riven Splicer, not from cycling
    lacks = set(lacks) - set(pos) - {neg}  # if the riven has it, the weapon can roll it
    pool = [s for s, a in attrs.items() if not a["spliced"] and col in a["b"] and s not in lacks]
    bonus = [s for s in pool if not attrs[s].get("never_bonus")]  # some traits only ever roll as curses
    sets = math.comb(len(bonus), len(pos))
    curses = sum(1 for s in pool if s not in pos and not attrs[s]["never_curse"])
    locked = math.comb(len(bonus) - 1, len(pos) - 1)  # one positive locked: the layout stays, the others re-roll
    return {"pool": len(bonus), "positives": 2 * sets, "exact": 4 * sets * (curses if neg else 1), "locked": locked,
            "kuva": 2 * sets * KUVA[-1], "kuva_locked": locked * 2 * KUVA[-1]}


def lacks(data, weapon):
    """The physical traits a weapon usually can't roll: under 25% of its damage is of that type (wiki)."""
    cat = WFCD_CAT.get(weapon["type"])
    if not cat:
        return []  # zaw and kitgun damage depends on the parts
    try:
        raw, at = net.cached_json(gamedata.WFCD.format(cat), f"wfcd_{cat}.json", 86400)
    except Exception:
        return []
    if _split.get(cat, (None,))[0] != at:
        _split[cat] = (at, {x.get("name"): x.get("damage") or {} for x in raw if isinstance(x, dict)})
    dmg = _split[cat][1].get(weapon["name"]) or {}
    total = dmg.get("total") or 0
    return [s for s, a in data["attributes"].items()
            if total and a.get("physical") and (dmg.get(a["wiki"].split()[0].lower()) or 0) < 0.25 * total]


# ---------------- warframe.market ----------------

def _get(url, settings):
    """warframe.market. net spaces the requests and, after a "too many requests", waits as long as the site says."""
    return net.get_json(url, market.headers(settings))


# warframe.market's terms (section 11, read 2026-12-12): at most 3 requests a second for listings, which net spaces,
# and 10 a minute for contracts, which riven searches are
CONTRACTS_PER_MINUTE = 10
_contracts = deque()  # when this copy's riven searches of the last minute went out
_contracts_lock = threading.Lock()


def _contract_turn():
    """Count a riven search against the 10 a minute, or say how long until the next one may go."""
    with _contracts_lock:
        now = time.monotonic()
        while _contracts and now - _contracts[0] >= 60:
            _contracts.popleft()
        if len(_contracts) >= CONTRACTS_PER_MINUTE:
            wait = math.ceil(60 - (now - _contracts[0]))
            raise net.Busy(f"warframe.market allows {CONTRACTS_PER_MINUTE} riven searches a minute: "
                           f"try again in {wait} s")
        _contracts.append(now)


def weapons(settings):
    """Riven weapons: [{slug, name, type, group, thumb}], from warframe.market (kept a day)."""
    data, _ = net.cached_json(f"{V2}/riven/weapons", "wfm_riven_weapons.json", 86400, market.headers(settings),
                              version=lambda: market.collection_version("rivens"))
    # warframe.market files arch-guns as rifle rivens, but their traits roll from the wiki's own Archgun column
    return [{"slug": w["slug"], "name": w["i18n"]["en"]["name"],
             "type": "archgun" if w.get("group") == "archgun" else w.get("rivenType"), "group": w.get("group"),
             "thumb": gamedata.WFM_IMG + w["i18n"]["en"]["thumb"] if w["i18n"]["en"].get("thumb") else None}
            for w in data.get("data") or [] if (w.get("i18n") or {}).get("en")]


def attributes(data, settings):
    """Every trait the helper knows, with warframe.market's name and which riven types can roll it."""
    try:
        raw, _ = net.cached_json(f"{V2}/riven/attributes", "wfm_riven_attributes.json", 86400,
                                 market.headers(settings), version=lambda: market.collection_version("rivens"))
        wfm = {a["slug"]: a for a in raw.get("data") or []}
    except Exception:  # offline: the wiki's names still work
        wfm = {}
    out = []
    for slug, a in data["attributes"].items():
        w = wfm.get(slug, {})
        out.append({"slug": slug, "name": ((w.get("i18n") or {}).get("en") or {}).get("name") or a["wiki"],
                    "columns": sorted(a["b"]), "unit": a["unit"], "shown": a["shown"], "spliced": a["spliced"],
                    "positiveOnly": bool(w.get("positiveOnly")), "negativeOnly": bool(w.get("negativeOnly"))})
    return sorted(out, key=lambda x: (x["spliced"], x["name"]))


def auctions(settings, weapon, positive=(), negative=None, sort="price_asc", direct=False):
    """Up to 100 riven listings for a weapon, cheapest (or dearest) first, as plain dicts."""
    q = {"type": "riven", "weapon_url_name": weapon, "sort_by": sort}
    if direct:  # fixed-price sales only: an auction's "price" is just where its bidding starts
        q["buyout_policy"] = "direct"
    if positive:
        q["positive_stats"] = ",".join(sorted(positive))
    if negative:
        q["negative_stats"] = negative  # a trait's slug, or "none"
    url = f"{V1}/auctions/search?{urlencode(q, safe=',/')}"

    def fetch():
        _contract_turn()  # only searches that are sent count: an answer from the cache costs nothing
        raw = _get(url, settings)
        return [_listing(a) for a in (raw.get("payload") or {}).get("auctions") or [] if a.get("visible", True)]
    return market._cached(("riven", url), 900, fetch)


def _listing(a):
    it, owner = a.get("item") or {}, a.get("owner") or {}
    attrs = it.get("attributes") or []
    return {"id": a.get("id"), "price": a.get("buyout_price") or a.get("starting_price"),
            "direct": a.get("is_direct_sell"),
            "rank": it.get("mod_rank") or 0, "rolls": it.get("re_rolls"), "name": it.get("name"),
            "pos": sorted(x["url_name"] for x in attrs if x.get("positive")),
            "neg": next((x["url_name"] for x in attrs if not x.get("positive")), None),
            "traits": [{"slug": x["url_name"], "value": x["value"], "positive": x.get("positive", True)}
                       for x in attrs],
            "seller": owner.get("ingame_name"), "status": owner.get("status")}


def _median(xs):
    return round(statistics.median(xs)) if xs else None


def _graded(data, rtype, listing):
    """A listing's roll quality, or None.

    Sellers often list a rank 0 riven with its max-rank numbers: try rank 8 too."""
    for rank in dict.fromkeys((listing["rank"], 8)):
        g = grade(data, rtype, rank, listing["traits"])
        if "error" not in g and not g["errors"]:
            return g["quality"]
    return None


def _prices(listings):
    prices = [x["price"] for x in listings]
    return {"listings": len(prices), "low": min(prices, default=None), "median": _median(prices)}


def report(data, settings, weapon, rank, traits, rolls=None):
    """Grade a riven and compare it with what warframe.market has listed for the same weapon."""
    w = next((x for x in weapons(settings) if x["slug"] == weapon), None)
    if not w:
        return {"error": "warframe.market doesn't list rivens for that weapon."}
    g = grade(data, w["type"], rank, traits)
    if "error" in g:
        return g
    out = {"weapon": w, "grade": g, "rolls": rolls, "kuva": kuva(rolls) if rolls is not None else None}
    pos = sorted(t["slug"] for t in traits if t.get("positive", True))
    neg = next((t["slug"] for t in traits if not t.get("positive", True)), None)
    out["odds"] = None if g["errors"] else odds(data, COLUMN.get(w["type"], w["type"]), pos, neg, lacks(data, w))
    try:
        same = auctions(settings, weapon, pos, neg or "none")
        exact = [dict(x) for x in same if x["pos"] == pos and x["neg"] == neg and x["price"] and x["price"] < TOP_PRICE]
        for x in exact:
            x["quality"] = _graded(data, w["type"], x)
        graded = [x for x in exact if x["quality"] is not None]
        better = [x for x in graded if x["quality"] > g["quality"]]
        floor = [x for x in auctions(settings, weapon) if x["price"] and x["price"] < TOP_PRICE]
        # the rolls the market pays most for: the stats its dearest fixed-price rivens share
        top = [x for x in auctions(settings, weapon, sort="price_desc", direct=True)
               if x["price"] and x["price"] < TOP_PRICE]
        stat_share = Counter(s for x in top for s in x["pos"])
        best_pos = sorted(s for s, _ in stat_share.most_common(3))
        curse = Counter(x["neg"] for x in top).most_common(1)
        best = {"pos": best_pos,
                "share": [{"slug": s, "share": round(n / len(top), 2)} for s, n in stat_share.most_common(6)],
                "no_curse": round(sum(1 for x in top if not x["neg"]) / len(top), 2) if top else None,
                "curse": curse[0][0] if curse else None, "sample": len(top), "yours": best_pos == pos}
        if best_pos and best_pos != pos:
            best.update(_prices([x for x in auctions(settings, weapon, best_pos)
                                 if x["pos"] == best_pos and x["price"] and x["price"] < TOP_PRICE]))
        elif best_pos:
            best.update(_prices(exact))
        q = {"type": "riven", "weapon_url_name": weapon, "positive_stats": ",".join(pos),
             "negative_stats": neg or "none", "polarity": "any", "sort_by": "price_asc"}
        keep = ("price", "rank", "rolls", "quality", "status", "seller", "name")
        cheapest = [dict({k: x[k] for k in keep}, whisper=market.contract_whisper(x["seller"]) if x["seller"] else None)
                    for x in exact[:5]]
        out["market"] = {
            "same": {"listings": len(exact), "low": min((x["price"] for x in exact), default=None),
                     "median": _median([x["price"] for x in exact]),
                     "online": sum(1 for x in exact if x["status"] in ("ingame", "online")),
                     "cheapest": cheapest},
            "rank_among": (round(sum(1 for x in graded if x["quality"] < g["quality"]) / len(graded), 3)
                           if graded else None),
            # the others' numbers don't fit: typos, or typed before Hotfix 44.1.3 evened out rivens
            "graded": len(graded),
            "better": {"listings": len(better), "median": _median([x["price"] for x in better]),
                       "low": min((x["price"] for x in better), default=None)},
            "weapon": _prices(floor),
            "best": best,
            "url": "https://warframe.market/auctions/search?" + urlencode(q, safe=",/")}
    except Exception as e:  # offline, warframe.market down or asking us to wait: the grade still stands
        out["market"] = {"error": str(e) if isinstance(e, net.Busy) else f"Couldn't ask warframe.market: {e}"}
    return out
