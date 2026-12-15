"""Live world state (sortie, Archon Hunt, Baro, fissures, cycles...) via api.warframestat.us, which parses DE's
world state."""
import datetime as dt
import re
import threading
import time

from . import net, store

URL = "https://api.warframestat.us/pc/?language=en"


def utcnow():
    return dt.datetime.now(dt.timezone.utc)


def iso(d):
    return d.isoformat().replace("+00:00", "Z")


def next_daily(now=None):
    now = now or utcnow()
    return (now + dt.timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)


def next_weekly(now=None):
    """Weekly reset: Monday 00:00 UTC (Archon Hunt, Circuit, Netracells, Archimedea, Descendia, Nightwave weeklies)."""
    now = now or utcnow()
    days = (7 - now.weekday()) % 7 or 7
    return (now + dt.timedelta(days=days)).replace(hour=0, minute=0, second=0, microsecond=0)


def daily_key(now=None):
    return (now or utcnow()).strftime("%Y-%m-%d")


def weekly_key(now=None):
    now = now or utcnow()
    monday = now - dt.timedelta(days=now.weekday())
    return "W" + monday.strftime("%Y-%m-%d")


def summarize(ws):
    """Turn warframestat's big document into the small pieces the coach and UI use."""
    out = {"timestamp": ws.get("timestamp")}
    s = ws.get("sortie") or {}
    if s.get("variants"):
        out["sortie"] = {"expiry": s.get("expiry"), "boss": s.get("boss"), "faction": s.get("faction"),
                         "missions": [{"node": v.get("node"), "type": v.get("missionType"),
                                       "modifier": v.get("modifier"), "tip": v.get("modifierDescription")}
                                      for v in s["variants"]]}
    a = ws.get("archonHunt") or {}
    if a.get("missions"):
        out["archonHunt"] = {"expiry": a.get("expiry"), "boss": a.get("boss"), "faction": a.get("faction"),
                             "missions": [{"node": m.get("node"), "type": m.get("type")} for m in a["missions"]]}
    sp = ws.get("steelPath") or {}
    if sp.get("currentReward"):
        out["teshin"] = {"item": sp["currentReward"].get("name"), "cost": sp["currentReward"].get("cost"),
                         "expiry": sp.get("expiry"), "rotation": sp.get("rotation", [])}
    vt = ws.get("voidTrader") or {}
    if vt.get("activation"):
        out["baro"] = {"active": bool(vt.get("active")) or _between(vt.get("activation"), vt.get("expiry")),
                       "activation": vt.get("activation"), "expiry": vt.get("expiry"), "location": vt.get("location"),
                       "inventory": [{"item": i.get("item"), "ducats": i.get("ducats"), "credits": i.get("credits")}
                                     for i in vt.get("inventory") or []]}
    va = ws.get("vaultTrader") or {}
    if va.get("expiry"):
        junk = ("Pack", "Bobble", "Accessor", "Armor", "Suit", "Dangle", "Crown", "Glyph", "Syandana", "Sigil",
                "Ephemera", "Skin")
        out["varzia"] = {"expiry": va.get("expiry"), "location": va.get("location"),
                         "items": sorted({i["item"] for i in va.get("inventory") or []
                                          if (i.get("item") or "").endswith(" Prime")
                                          and not i["item"].startswith("M P V")
                                          and not any(j in i["item"] for j in junk)})[:40]}
    nw = ws.get("nightwave") or {}
    if nw.get("activeChallenges"):
        out["nightwave"] = {"season": nw.get("season"), "expiry": nw.get("expiry"),
                            "challenges": [{"id": c.get("id"), **_act(c.get("title"), c.get("desc")),
                                            "standing": c.get("reputation"), "daily": c.get("isDaily"),
                                            "elite": c.get("isElite"), "expiry": c.get("expiry")}
                                           for c in nw["activeChallenges"]]}
    out["fissures"] = [{"node": _node(f.get("node")), **_code(f.get("node")),
                        # "Convoy_defense" reads "Convoy Defense"
                        "type": ((f.get("missionType") or "").replace("_", " ").title()
                                 if "_" in (f.get("missionType") or "") else f.get("missionType")),
                        "tier": f.get("tier"), "tierNum": f.get("tierNum"),
                        # "TauNode155": no faction yet
                        "faction": None if re.fullmatch(r"\w+Node\d+", f.get("enemy") or "") else f.get("enemy"),
                        "expiry": f.get("expiry"), "storm": f.get("isStorm"), "hard": f.get("isHard")}
                       for f in ws.get("fissures") or [] if not f.get("expired")]
    out["invasions"] = [{"node": i.get("node"), "desc": i.get("desc"), "completion": i.get("completion"),
                         "attacker": _reward(i.get("attacker")), "defender": _reward(i.get("defender"))}
                        for i in ws.get("invasions") or [] if not i.get("completed")]
    cycles = {}
    for key, label in (("earthCycle", "Earth"), ("cetusCycle", "Cetus"), ("vallisCycle", "Orb Vallis"),
                       ("cambionCycle", "Cambion Drift"), ("zarimanCycle", "Zariman"), ("duviriCycle", "Duviri")):
        c = ws.get(key) or {}
        if c.get("expiry"):
            # "fass" -> "Fass"
            cycles[label] = {"state": (c.get("state") or "").capitalize() or None, "expiry": c.get("expiry")}
    out["cycles"] = cycles
    dc = ws.get("duviriCycle") or {}
    out["circuit"] = {c.get("category"): [_pretty(x) for x in c.get("choices") or []] for c in dc.get("choices") or []}
    out["events"] = [{"name": e.get("description"), "tooltip": e.get("tooltip"), "node": e.get("node"),
                      "expiry": e.get("expiry"),
                      "progress": e.get("health") if e.get("health") is not None else e.get("currentScore"),
                      "rewards": sorted({i for r in e.get("rewards") or [] for i in r.get("items") or []}),
                      # where an event's own node is a code ("Birog"), the Relay it sits beside says where to look
                      "victim": e.get("victimNode"), "drops": sorted(set(e.get("archwingDrops") or []))}
                     for e in ws.get("events") or [] if not e.get("expired")]
    arch = []
    for x in ws.get("archimedeas") or []:
        kind = (x.get("typeKey") or x.get("type") or "").replace(" ", "")
        arch.append({"type": kind,
                     "name": {"CT_LAB": "Deep Archimedea", "CT_HEX": "Temporal Archimedea"}.get(kind, kind),
                     "expiry": x.get("expiry"),
                     "missions": [{"type": m.get("missionType"), "deviation": (m.get("deviation") or {}).get("name"),
                                   "risks": [r.get("name") for r in m.get("risks") or []]}
                                  for m in x.get("missions") or []]})
    out["archimedea"] = arch
    de = ws.get("descendia") or {}
    if de.get("expiry"):
        out["descendia"] = {"expiry": de.get("expiry"), "floors": len(de.get("challenges") or [])}
    cal = ws.get("calendar") or {}
    if cal.get("days"):
        out["calendar"] = {"expiry": cal.get("expiry"), "season": cal.get("season")}
    dd = (ws.get("dailyDeals") or [None])[0]
    if dd:
        out["darvo"] = {"item": dd.get("item"), "price": dd.get("salePrice"), "original": dd.get("originalPrice"),
                        "expiry": dd.get("expiry"), "left": (dd.get("total") or 0) - (dd.get("sold") or 0)}
    cwi = ws.get("clanWeeklyInitiative") or {}
    if cwi.get("bonusRegion"):
        out["clan"] = {"region": cwi.get("bonusRegion"), "expiry": cwi.get("expiry")}
    out["news"] = [{"message": n.get("message"), "link": n.get("link"), "date": n.get("date")}
                   for n in (ws.get("news") or [])[-6:]][::-1]
    return out


def _node(name):
    """New nodes come through as code names until the data catches up after an update ("TauNode124")."""
    return "Tau System" if re.fullmatch(r"TauNode\d+", name or "") else name


def _code(name):
    """A code-named node keeps its code, so the app can name it from the item data's node list once that knows it."""
    return {"code": name} if re.fullmatch(r"TauNode\d+", name or "") else {}


def _act(title, desc):
    """A Nightwave act DE hasn't written yet comes titled from its code ("Season Weekly Hard High Ground") with a
    "[PH] ..." description: keep the act's own name and drop the placeholder."""
    if (desc or "").startswith("[PH]"):
        return {"title": re.sub(r"^Season (?:Daily|Weekly)(?: Hard)? (?=\S)", "", title or "") or title, "desc": None}
    return {"title": title, "desc": desc}


def _pretty(code):
    """The Circuit lists weapons by code name (AckAndBrunt, NamiSolo)."""
    return {"AckAndBrunt": "Ack & Brunt"}.get(code) or re.sub(r"(?<=[a-z])(?=[A-Z])", " ", str(code))


def _reward(side):
    side = side or {}
    r = side.get("reward") or {}
    items = [f'{c["count"]}x {c.get("type")}' if isinstance(c.get("count"), int) and c["count"] > 1 else c.get("type")
             for c in r.get("countedItems") or []] + list(r.get("items") or [])
    return {"faction": side.get("faction"), "reward": ", ".join(i for i in items if i)}


def _between(a, b):
    try:
        now = utcnow()
        return (dt.datetime.fromisoformat(a.replace("Z", "+00:00")) <= now
                < dt.datetime.fromisoformat(b.replace("Z", "+00:00")))
    except (AttributeError, ValueError):
        return False


class World:
    """Refreshes every minute in a worker thread; keeps the last good copy if the service is down."""

    def __init__(self, on_change=None):
        self.data = {}
        self.error = None
        self.fetched = None
        self.on_change = on_change
        self._stop = threading.Event()
        self._fails = 0  # misses in a row

    def refresh(self):
        try:
            ws = net.get_json(URL, timeout=20)
            self.data = summarize(ws)
            self.fetched = time.time()
            self.error, self._fails = None, 0
        except Exception as e:
            self._fails += 1
            if self._fails == 1:  # once per outage, not every minute
                store.log_error(f"world state fetch failed: {e}")
            if self.data and self._fails < 3:  # one slow minute isn't worth a warning while the last copy is fresh
                return
            self.error = ("The world-state service isn't answering right now (busy, or no internet): "
                          + ("showing the last copy." if self.data
                             else "timers and today's missions fill in once it's back."))
        if self.on_change:
            self.on_change("world")

    def run(self, interval=60):
        while not self._stop.is_set():
            self.refresh()
            self._stop.wait(interval if self.fetched else 10)  # nothing to show yet: try again soon

    def stop(self):
        self._stop.set()
