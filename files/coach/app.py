"""Holds the coach's state, runs the background workers and applies the player's changes."""
import copy
import datetime as dt
import json
import queue
import random
import re
import threading
import time
import uuid
from pathlib import Path

from . import VERSION, WHATS_NEW, baro, builds, engine, gamedata, market, rivens, starchart, store
from .achievements import Achievements
from .eelog import LogWatcher
from .gamedata import GameData
from .world import World, utcnow, iso

def _startup_enabled():
    try:
        from .winapp import startup_enabled
        return startup_enabled()
    except (ImportError, OSError):
        return False


DEFAULT_SETTINGS = {
    "theme": "lotus", "accent": None, "motion": "full", "density": "comfortable", "scale": 1.0, "glass": True,
    "particles": True, "images": True, "focus": "balanced", "session_minutes": 60, "session_unlimited": False,
    "next_count": 10, "start_view": "coach", "avoid": [], "spoilers": False,
    "hud": {"enabled": True, "top": True, "opacity": 0.94, "next": True, "timers": True, "checklist": True,
            "location": True, "rewards": True, "hover": True, "tips": True, "keys": True,
            "size": 1.0, "fade": "normal", "peek": True},
    "frameless": True,
    "travel": {"enabled": False, "start": False},  # the macro: off until the player turns it on
    "hotkeys": {"hud": "F8", "panel": "F9", "route": "F7", "copy": "F10"},
    "platform": "pc", "crossplay": True, "read_log": True, "eelog_path": None,
    "notify": {"baro": True, "watch": True, "resets": True, "sound": False, "quests": True}, "clock24": True,
}
DEFAULT_PLAYER = {"mr": None, "quests": {}, "flags": {}, "standing": {}, "owned": {}, "goals": [], "done": {},
                  "ach": {},
                  "guide_progress": {}, "dismissed": {}, "watch": [], "relic": None, "onboarded": False,
                  "seen_version": None, "next_id": None, "builds": [], "log_quests": {}, "last_loadout": None}
SETTING_TYPES = {"theme": str, "accent": (str, type(None)), "motion": str, "density": str, "scale": (int, float),
                 "glass": bool, "particles": bool, "images": bool, "focus": str, "session_minutes": int,
                 "session_unlimited": bool, "next_count": int, "start_view": str, "avoid": list,
                 "spoilers": bool, "hud": dict, "hotkeys": dict, "platform": str, "crossplay": bool, "read_log": bool,
                 "eelog_path": (str, type(None)), "notify": dict, "clock24": bool, "frameless": bool, "travel": dict}


BUILD_ID_FIELDS = ("item", "name", "mods", "arcanes", "from")
# The travel macro presses keys and moves the mouse in the game. It stays in the publisher's own copy only: published
# builds and updates leave coach/travel.py out (tools/publish_update.py, build_app.py), so they can't drive the game.
MACRO = (Path(__file__).resolve().parent / "travel.py").exists()
# worth an alert line when rare
BARO_KINDS = ("Mod", "Primary", "Secondary", "Melee", "Arch-Gun", "Arch-Melee", "Archwing")
BUILD_SOURCES = ("mine", "loadout", "guide", "starter", "import")  # where a saved build came from (My builds shows it)


def _same_build(a, b):
    return all(a.get(k) == b.get(k) for k in BUILD_ID_FIELDS)


def _fold_builds(p):
    """Pressing Track twice used to save the same build twice: keep the first copy, with every part ticked in any
    copy, the most Forma and a Reactor if any copy had one, and point goals at it."""
    keep = []
    for b in p.get("builds") or []:
        twin = next((k for k in keep if _same_build(k, b)), None)
        if not twin:
            keep.append(b)
            continue
        twin["have"] = sorted(set(twin.get("have") or []) | set(b.get("have") or []))
        twin["forma"] = max(twin.get("forma") or 0, b.get("forma") or 0)
        twin["reactor"] = bool(twin.get("reactor") or b.get("reactor"))
        for g in p.get("goals") or []:
            if g.get("build") == b.get("id"):
                g["build"] = twin["id"]
    p["builds"] = keep


def _price_news(w, p):
    """(over the player's line, worth telling them): the first price over the line, or a better one than last time,
    so a price wobbling under the line (49, 48, 49...) doesn't alert every check."""
    hit = bool((w.get("below") and p <= w["below"]) or (w.get("above") and p >= w["above"]))
    was = w.get("last_hit")
    return hit, hit and (was is None or (p < was if w.get("below") else p > was))


RENAMED_GUIDES = {"tau_prep": "tau_start"}  # a guide rewritten under a new id keeps the goals made from the old one


def _merge(defaults, saved):
    out = copy.deepcopy(defaults)
    for k, v in (saved or {}).items():
        if isinstance(out.get(k), dict) and isinstance(v, dict):
            out[k] = {**out[k], **v}
        else:
            out[k] = v
    return out


class App:
    def __init__(self):
        store.ensure_dirs()
        self.db = engine.load_db()
        self.settings = _merge(DEFAULT_SETTINGS, store.load("settings.json", {}))
        self.player = _merge(DEFAULT_PLAYER, store.load("player.json", {}))
        _fold_builds(self.player)
        for g in self.player["goals"]:
            if g.get("guide") in RENAMED_GUIDES:
                g["guide"] = RENAMED_GUIDES[g["guide"]]
        self._lo_cache = (None, None)  # (log time, game data version) -> named loadout
        self.lock = threading.RLock()
        self.game = GameData()
        self.achievements = Achievements()
        self.world = World(on_change=lambda what: (self.world_changed(), self.changed(what)))
        self.log = LogWatcher(self.settings.get("eelog_path"), on_event=self.on_log)
        self.clients = []
        self.version = 0
        self._dirty = threading.Event()
        self._stop = threading.Event()
        self.window = None  # set by the launcher (Edge window, hotkeys)
        self.hud = None     # set by the launcher (the in-game overlay)
        self.tray = None
        self.updater = None
        self.relaunch = None  # set by "Restart to update": the command wf_coach runs after shutting down
        self.travel = None    # the travel macro, made on first use (Windows only)
        self._baro = None
        self.prices = {}    # slug -> (time, lowest price)
        self.deal = None    # the last buy alert that hit: who sells it and the whisper the copy key hands you
        self._watch_now = threading.Event()  # an alert was just added: check prices now, not in 5 minutes

    # ---------- life cycle ----------
    def start(self):
        def game():
            # Keeps trying while offline (the PC may start the coach before the network is up) and
            # reloads twice a day so a coach left running picks up new drop tables.
            wait = 30
            while not self._stop.is_set():
                self.game.load()
                self.changed("game")
                if self._stop.wait(12 * 3600 if self.game.ready else wait):
                    return
                wait = min(wait * 2, 900)
        def steam():
            while not self._stop.is_set():
                before = (self.achievements.mtime, self.achievements.source)
                self.achievements.refresh()
                if (self.achievements.mtime, self.achievements.source) != before:
                    self.changed("achievements")
                self._stop.wait(120)
        self.log.enabled = bool(self.settings.get("read_log", True))
        for target in (game, steam, self.world.run, self._pusher, self._watcher, self.log.run):
            threading.Thread(target=target, daemon=True).start()

    def stop(self):
        self._stop.set()
        self._watch_now.set()  # wake the price checker so it sees the stop
        self.world.stop()
        self.log.stop()

    # ---------- change notification (server-sent events) ----------
    def changed(self, what=""):
        self.version += 1
        self._dirty.set()

    def subscribe(self):
        q = queue.Queue(maxsize=50)
        with self.lock:
            self.clients.append(q)
        return q

    def unsubscribe(self, q):
        with self.lock:
            if q in self.clients:
                self.clients.remove(q)

    def broadcast(self, kind, data):
        msg = (kind, json.dumps(data, ensure_ascii=False, default=str))
        with self.lock:
            for q in list(self.clients):
                try:
                    q.put_nowait(msg)
                except queue.Full:
                    pass

    def _pusher(self):
        """Coalesce changes: at most ~3 state pushes a second, and one a minute so timers and resets stay right."""
        last_minute = None
        while not self._stop.is_set():
            fired = self._dirty.wait(1.0)
            minute = int(time.time() // 60)
            if minute != last_minute:
                self._reset_notes()
            if fired or minute != last_minute:
                self._dirty.clear()
                last_minute = minute
                try:
                    self.broadcast("state", self.snapshot())
                except Exception as e:
                    store.log_error("state build failed", e)
                self._stop.wait(0.3)

    def _reset_notes(self, now=None):
        """Daily (00:00 UTC) and weekly (Monday 00:00 UTC) resets: a note in the coach and the HUD, if wanted."""
        now = now or dt.datetime.now(dt.timezone.utc)
        mark = (now.date(), now.isocalendar()[:2])
        seen, self._resets = getattr(self, "_resets", None), mark
        if not seen or not self.settings["notify"].get("resets", True):
            return
        if mark[1] != seen[1]:
            self.toast("Weekly reset: Archon Hunt, The Circuit, Netracells and the other weeklies are fresh.")
        elif mark[0] != seen[0]:
            self.toast("Daily reset: the Sortie, your dailies and Nightwave's daily acts are fresh.")

    def toast(self, text, kind="info", sticky=False, hud=None):
        """A note in the coach window and, so you see it in game, in the HUD (`hud`: a shorter line for it)."""
        t = {"id": uuid.uuid4().hex[:8], "text": text, "kind": kind, "sticky": sticky, "at": time.time(), "hud": hud}
        self.broadcast("toast", t)

    def world_changed(self):
        b = (self.world.data or {}).get("baro") or {}
        visit = b.get("activation")
        if (b.get("active") and visit and self.player.get("baro_alerted") != visit
                and self.settings["notify"].get("baro", True)):
            with self.lock:  # once per visit, also when the coach starts after he arrived
                self.player["baro_alerted"] = visit
                store.save("player.json", self.player)
            full, short = self._baro_news(b)
            self.toast(full, "market", True, hud=short)
        self._baro = bool(b.get("active"))

    def _baro_items(self, b):
        """Baro's stock with each item's rarity (how often he brings it) and the saved builds that need it."""
        idx, today = baro.index(self.db.get("baro")), (b.get("activation") or "")[:10]
        with self.lock:
            builds_ = copy.deepcopy(self.player.get("builds") or [])
            last = copy.deepcopy(self.player.get("last_loadout"))
        loadout = self._loadout(self.log.snapshot().get("loadout") or last)
        have = {n.lower() for n in self._fitted(loadout)}
        # what you're running right now counts too: Primed Heated Charge upgrades the Heated Charge you have equipped
        builds_ += [{"id": None, "name": f'your equipped {it["name"]}', "item": it["name"], "mods": it["mods"],
                     "arcanes": it["arcanes"], "have": [it["name"]] + it["mods"] + it["arcanes"]}
                    for it in (loadout or {}).get("items") or []]
        out, stock = [], [it for it in b.get("inventory") or [] if it.get("item")]
        # the wiki's names: "Neo O1 Relic (Intact)" has a market price as "Neo O1 Relic"
        wiki = baro.names(idx, stock, today) if today else {}
        for it in stock:
            name = wiki.get(it["item"], it["item"])
            rec = self.game.items.get(name.lower()) if self.game.ready else None
            out.append({"item": name, "ducats": it.get("ducats"), "credits": it.get("credits"),
                        "kind": (rec or {}).get("kind"),
                        "slug": self.game.market_by_name.get(name.lower()) if self.game.ready else None,
                        "history": baro.history(idx, name, today) if today else None,
                        "builds": baro.for_builds(name, builds_, have, self.game.cheaper) if self.game.ready else []})
        return out

    def _baro_news(self, b):
        """The arrival alert: where, until when, what your builds need and what's rare this time; and a line short
        enough for the HUD, read at a glance in game (where, until when, the items your builds need)."""
        items = self._baro_items(b)
        try:
            end = dt.datetime.fromisoformat(b["expiry"].replace("Z", "+00:00")).astimezone()
            until = end.strftime("%a %H:%M" if self.settings.get("clock24", True) else "%a %I:%M %p")
        except (KeyError, TypeError, ValueError):
            until = "Sunday"
        mine = [f'{i["item"]} ({"upgrades" if x["kind"] == "upgrade" else "for"} {x["build"]})'
                for i in items for x in i["builds"][:1]]
        rare = [i["item"] for i in items
                if (i["history"] or {}).get("label") in ("New", "Rare") and i["kind"] in BARO_KINDS]
        text = f"Baro Ki'Teer is at {b.get('location')} until {until}."
        if mine:
            text += " For your builds: " + "; ".join(mine[:3]) + "."
        if rare:
            text += " Rare this time: " + ", ".join(rare[:3]) + "."
        names = list(dict.fromkeys(i["item"] for i in items if i["builds"]))
        short = (f"Baro Ki'Teer: {b.get('location')} until {until}."
                 + (f" For your builds: {', '.join(names[:2])}." if names else ""))
        return text + " World tab: his whole stock with prices.", short

    def baro_report(self):
        """Baro's stock this visit with rarity, warframe.market prices and the builds that need each item."""
        b = (self.world.data or {}).get("baro") or {}
        if not b.get("activation"):
            return {"error": "No word on Baro yet: the world state hasn't loaded."}
        items = self._baro_items(b)
        for i in items:  # network: outside the lock, cached 15 minutes
            try:
                i["platinum"] = self.price(i["slug"]) if i["slug"] else None
            except Exception:
                i["platinum"] = None
        order = {"Mod": 0, "Primary": 1, "Secondary": 1, "Melee": 1, "Arch-Gun": 1, "Arch-Melee": 1}
        items.sort(key=lambda i: (not i["builds"], order.get(i["kind"], 2), -(i.get("platinum") or 0), i["item"]))
        return {k: b.get(k) for k in ("active", "location", "activation", "expiry")} | {"items": items}

    def route(self):
        """Plain directions to the place the top next step needs."""
        snap = self.snapshot()
        c = next((c for c in snap["next"] if c["kind"] != "info"), None)
        if not c:
            return {"title": "Nothing urgent", "lines": ["Pick a guide or a goal in the coach (F9)."]}
        lines = []
        node = None
        if c.get("quest"):
            q = next((q for q in self.db["quests"]["quests"] if q["id"] == c["quest"]), {})
            start = q.get("start", "")
            if q.get("where"):  # it starts somewhere else first: a Relay, Cetus, Baro's quest blueprint...
                lines = [q["where"], start]
            else:
                lines = ["Esc > Codex > Quests", f"Choose {q.get('name', c['title'])} and press Start."]
                # the first two lines say that part
                rest = re.sub(r"^Codex > Quests(?: after [^,.]*)?[,.]\s*", "", start)
                if rest:
                    lines.append(rest[0].upper() + rest[1:])
        elif c.get("activity"):
            t = next((t for t in snap["tasks"] if t["id"] == c["activity"]), {})
            lines = [t.get("where", "")] + (t.get("detail") or [])[:3]
            node = t.get("travel")  # {"planet", "name"}: where the travel macro can take you for it
        elif c.get("guide"):
            g = self.guide(c["guide"]) or {}
            step = (g.get("steps") or [{}])[c.get("step") or 0]
            node = step.get("node_info")
            lines = [step.get("text", "")]
        elif c.get("item") and self.game.ready:
            src = next(iter(self.game.sources(c["item"])), None)
            if src and src["kind"] == "mission":
                node = src.get("node_info") or {"name": src["node"], "planet": src["planet"], "type": src["type"]}
                lines = [f"{src['type']}{', rotation ' + src['rotation'] if src.get('rotation') else ''}: "
                         f"{src.get('chance')}% per run"]
            elif src and src["kind"] == "relic":
                farm = (src.get("farm") or [None])[0]
                lines = [f"{src['label']} ({'vaulted: buy it or trade' if src.get('vaulted') else 'farmable'})"]
                if farm:
                    node = farm.get("node_info") or {"name": farm["node"], "planet": farm["planet"],
                                                     "type": farm["type"]}
                    lines.append(f"Farm the relic at {farm['label']}, then open it in a Void Fissure.")
            elif src:
                lines = [src["label"]]
                # farm spots read "Zeugma (Phobos), Survival" or "Assur or Ophelia (Uranus)": the first we can find
                spots = [s for s in self.game.sources(c["item"]) if s["kind"] == "farm"]
                node = next((n for s in spots for n in [self._farm_node(s["label"])] if n), None)
        elif c.get("achievement"):
            a = next((a for a in self.achievement_list()["items"] if a["api"] == c["achievement"]), {})
            if a.get("node") and self.game.ready:
                name, _, planet = a["node"].partition("|")
                node = self.game.node(name, planet)
            lines = (a.get("steps") or [])[:2]
        else:
            lines = (c.get("steps") or [])[:3]
        if node:
            lv = node.get("levels") or [None, None]
            lines = [self._chart_path(node) or f"Esc > Navigation > {node.get('planet')} > {node.get('name')}",
                     " · ".join(x for x in (node.get("type"), node.get("faction"),
                                            f"lv {lv[0]}-{lv[1]}" if lv[0] else "") if x)] + lines
        target = {"planet": node.get("planet"), "node": node.get("name"), "id": node.get("id")} if node else None
        if target and node.get("steel") is not None:
            target["steel"] = bool(node["steel"])
        return {"title": c["title"], "lines": [x for x in lines if x][:5], "target": target}

    def _chart_path(self, node):
        """The HUD's 'Esc > ...' line from the star chart map: it knows Railjack regions, Duviri, Höllvania..."""
        try:
            if not hasattr(self, "_chart"):
                self._chart = starchart.load_chart()
            return starchart.directions(self._chart, node.get("planet"), node.get("name"), node.get("id"))
        except Exception:  # an odd map entry: the plain line
            return None

    def _chart_planets(self):
        if not hasattr(self, "_planets"):
            try:
                chart = json.loads((engine.DB / "starchart.json").read_text("utf-8"))
                self._planets = sorted(chart.get("planets") or {})
            except (OSError, ValueError):
                self._planets = []
        return self._planets

    def _farm_node(self, label):
        m = re.match(r"^(.+?) \(([^)]+)\)", label or "")
        if not m:
            return None
        for name in re.split(r",| or ", m.group(1)):
            n = self.game.node(name.strip(), m.group(2).strip())
            if n:
                return n
        return None

    def show_route(self):
        r = self.route()
        self.broadcast("route", r)
        if self.hud:
            self.hud.show()
        tr = self.settings.get("travel") or {}
        if MACRO and tr.get("enabled") and r.get("target"):
            if (self.log.snapshot().get("place") or "") != "Orbiter":
                self.toast("The travel macro starts from your Orbiter: follow the HUD directions from here.", "info")
                return r
            res = self.travel_to(r["target"], start=bool(tr.get("start")))
            self.toast(res["text"], "good" if res["ok"] else "info")
        return r

    def travel_to(self, target, start=False, skip_esc=False):
        if not MACRO:  # published builds don't carry the macro (see MACRO)
            return {"ok": False, "text": "This version has no travel macro: F7 shows the way on the HUD."}
        if self.travel is None:
            from .travel import Travel
            self.travel = Travel(self)
        return self.travel.go(target.get("planet"), target.get("node"), target.get("id"), start=start,
                              skip_esc=skip_esc,
                              say=lambda text: self.toast(text, "info"), steel=target.get("steel"),
                              tau_done=self._quest_done("tau"))

    def _quest_done(self, qid):
        """Done by the player's tick, the game log or Steam: the same view the coach's cards use."""
        with self.lock:
            player = copy.deepcopy(self.player)
        log = self.log.snapshot()
        log["quests"] = {**(player.get("log_quests") or {}), **(log.get("quests") or {})}
        steam = {"mr": self.achievements.detected_mr(), "quests": self.achievements.detected_quests()}
        return bool(engine.player_view(player, log, self.db, steam)["quests"].get(qid))

    # ---------- log events ----------
    def _remember_quests(self):
        """Every game start writes a new EE.log: keep what it said about quests, or a restart would undo them."""
        live = self.log.snapshot().get("quests") or {}
        with self.lock:
            seen = self.player.setdefault("log_quests", {})
            before = dict(seen)
            seen.update({k: True for k, v in live.items() if v})
            for k, v in live.items():
                if not v:
                    seen.pop(k, None)  # the game says not done (another account?): believe it
            if seen != before:
                store.save("player.json", self.player)

    def _remember_loadout(self):
        """Each game start writes a new EE.log, and quests and hubs list no gear: keep the last mission's list so Builds
        still shows what you use, and build reports still count what you have fitted."""
        lo = self.log.snapshot().get("loadout")
        if not lo:
            return
        with self.lock:
            if self.player.get("last_loadout") != lo:
                self.player["last_loadout"] = lo
                store.save("player.json", self.player)

    def on_log(self, kind, data):
        if kind in ("quest", "loaded", "questend"):
            self._remember_quests()
        if kind == "loadout":
            self._remember_loadout()
        if kind == "questend":  # no need to press "I finished it": say so in the coach and the HUD
            short = (self.log.snapshot().get("quest_done") or "").replace("/Lotus/Types/Keys/", "")
            q = next((q for q in self.db["quests"]["quests"] if q.get("key") == short), None)
            if q and self.settings["notify"].get("quests", True):
                self.toast(f"Quest done: {q['name']}. Your next step moved on.", "info")
        if kind == "rewards" and self.settings["hud"].get("rewards", True):
            def rewards():  # price lookups take a moment: don't hold up reading the log
                relic = self.player.get("relic")
                self.broadcast("rewards", self.relic_report(relic) if relic else {})
                if self.hud:
                    self.hud.show()
            threading.Thread(target=rewards, daemon=True).start()
        elif kind == "hover":
            st = self.log.snapshot().get("hover") or {}
            if self.travel:
                self.travel.on_hover(st.get("id"), st.get("at") or 0)
            if self.settings["hud"].get("hover", True):
                self.broadcast("hover", self.node_report(st.get("id"), st.get("name")))
        if kind in ("login", "quest", "questend", "mr", "starxp", "level", "loaded", "restart", "rewards", "end",
                    "arcanes", "loadout"):
            self.changed("log")

    # ---------- the full picture for the UI ----------
    def snapshot(self):
        now = utcnow()
        with self.lock:
            player = copy.deepcopy(self.player)
            settings = copy.deepcopy(self.settings)
        log = self.log.snapshot()
        # this session's log has the last word
        log["quests"] = {**(player.get("log_quests") or {}), **(log.get("quests") or {})}
        running = (log.get("quest_now") or [None])[0]
        if (log.get("place") or "").startswith("Quest") and running and running != log.get("quest_done"):
            key = running.replace("/Lotus/Types/Keys/", "")
            q = next((q for q in self.db["quests"]["quests"] if q.get("key") == key), None)
            if q:  # the top bar and HUD say which quest, not the level's file name
                log["place"] = f"Quest: {q['name']}"
        loadout = self._loadout(log.pop("loadout", None) or player.get("last_loadout"))  # a game restart forgets it
        wd = self._world_data()
        steam = {"mr": self.achievements.detected_mr(), "quests": self.achievements.detected_quests()}
        pv = engine.player_view(player, log, self.db, steam)
        task_list = engine.tasks(pv, player, wd, self.db, settings, now)
        achs = {a["api"]: a for a in self.achievement_list(player, pv["mr"])["items"]}
        player["_fitted"] = self._fitted(loadout)  # what you have equipped is yours: build goals count it
        cards = engine.next_steps(pv, task_list, player, wd, self.db, settings, self.game, now, achs)
        del player["_fitted"]
        guides = []
        for g in self.db["guides"]["guides"]:
            ok, missing = engine.check(g.get("requires"), pv, self.db)
            guides.append({k: g.get(k) for k in ("id", "title", "category", "summary", "minutes", "focus", "goal")}
                          | {"available": ok, "missing": missing,
                              "progress": len((player.get("guide_progress") or {}).get(g["id"], [])),
                              "steps": len(g["steps"])})
        if (wd.get("circuit") or {}).get("hard"):  # next week's Steel Path adapters, from the wiki's rotation
            wd = dict(wd, circuit=dict(wd["circuit"], next=builds.circuit_next(self.db["incarnons"]["circuit"],
                                                                                 wd["circuit"]["hard"])))
        return {
            "version": self.version, "app": VERSION, "now": iso(now),
            "whatsNew": WHATS_NEW if player.get("seen_version") != VERSION else [],
            "settings": settings, "player": player,
            "view": {k: pv[k] for k in
                     ("mr", "mr_known", "mr_band", "mr_source", "flags", "standing", "quests", "detected")},
            "log": log, "world": wd, "worldError": self.world.error, "worldFetched": self.world.fetched,
            "game": {"ready": self.game.ready, "error": self.game.error, "updated": self.game.updated},
            "tasks": task_list, "next": cards[:settings.get("next_count", 10)],
            "plan": engine.session_plan(cards, None if settings.get("session_unlimited")
                                               else settings.get("session_minutes", 60)),
            "progress": engine.progress(pv, self.db), "essentials": self.db["essentials"]["groups"],
            "missing": engine.missing_essentials(pv, self.db)[:12], "guides": guides,
            "focusLabels": engine.FOCUS_LABELS,
            "achievements": {"total": len(achs), "done": sum(a["done"] for a in achs.values()),
                             "source": self.achievements.source or "manual"},
            "update": dict(self.updater.status, off=self.updater.why_off()) if self.updater else {"state": "off"},
            "startup": _startup_enabled(),
            "hotkeysTaken": sorted(getattr(self.window, "taken", ())),
            "lastHotkey": getattr(self.window, "last_key", None),
            "lastFocus": getattr(self.window, "last_focus", None),
            "travel": {"planets": self._chart_planets(), "last": getattr(self.travel, "last", None),
                       "available": MACRO},
            "loadout": loadout,
            "deal": self.deal if self.deal and time.time() - self.deal["at"] < DEAL_FOR else None,
            # each goal's name: its guide's title, its achievement or build, else the item it asks for
            "goalLabels": {g["id"]: (next((x["title"] for x in self.db["guides"]["guides"]
                                           if x["id"] == g.get("guide")), None)
                                     or (f'Achievement: {achs[g["achievement"]]["name"]}'
                                         if g.get("achievement") in achs else None)
                                     or next((f'Build: {b["name"]}' for b in player["builds"]
                                              if b["id"] == g.get("build")), None)
                                     or g.get("item") or "Goal")
                           for g in player.get("goals") or []},
        }

    # ---------- builds, tier lists and fissures ----------
    def _loadout(self, lo):
        """Your gear from the last mission's load list in EE.log, named from the item data."""
        if not lo or not self.game.ready:
            return None
        key = (lo["at"], self.game.updated)
        if self._lo_cache[0] != key:
            self._lo_cache = (key, self.game.loadout(lo["paths"]))
        return {"at": lo["at"], "items": self._lo_cache[1]}

    @staticmethod
    def _fitted(loadout):
        return sorted({n for it in (loadout or {}).get("items") or []
                       for n in [it["name"]] + it["mods"] + it["arcanes"]})

    def build_report(self, bid):
        """Everything one build needs: what you have, where to get the rest, Endo, trade links, cheaper versions."""
        with self.lock:
            b = copy.deepcopy(next((x for x in self.player["builds"] if x["id"] == bid), None))
        if not b:
            return {"error": "No such build."}
        if not self.game.ready:
            return {"error": "Game data is still loading."}
        g = self.game
        have = set(b.get("have") or [])
        fitted = set(self._fitted(self._loadout(self.log.snapshot().get("loadout") or self.player.get("last_loadout"))))
        rows = []

        def add(name, kind):
            info, rec = g.info(name), g.items.get(name.lower(), {})
            row = {"name": info.get("name", name), "key": name, "kind": kind, "have": name in have or name in fitted,
                   "fitted": name in fitted, "slug": info.get("slug"), "image": info.get("image") or info.get("thumb"),
                   "where": engine.where_lines(info), "advice": info.get("advice"), "effect": rec.get("effect"),
                   "rarity": rec.get("rarity"), "known": bool(rec)}
            if kind == "Mod":
                row["endo"] = gamedata.endo_to_max(rec)
            elif kind == "Arcane":
                row["copies"] = gamedata.copies_to_max(rec)
            alt = g.cheaper(name)
            if alt:
                a = g.info(alt)
                row["alt"] = {"name": a["name"], "slug": a.get("slug"), "where": engine.where_lines(a)[:1]}
            rows.append(row)

        kind = (g.items.get(b["item"].lower()) or {}).get("kind")
        add(b["item"], kind or "Item")
        for m in b["mods"]:
            add(m, "Mod")
        for a in b["arcanes"]:
            add(a, "Arcane")
        if b.get("reactor"):
            boost = "Orokin Reactor" if kind in ("Warframe", "Pet", "Sentinel", "Archwing") else "Orokin Catalyst"
            rows.append({"name": boost, "key": boost, "kind": "Boost", "have": boost in have,
                         "where": ["Nightwave Cred offerings, Invasions and events, or the in-game Market."]})
        if b.get("forma"):
            rows.append({"name": f"Forma x{b['forma']}", "key": "Forma", "kind": "Forma", "have": "Forma" in have,
                         "where": ["Void Relic rewards (very common), Nightwave Cred offerings, "
                                   "or the in-game Market."]})
        need = [r for r in rows if not r["have"]]
        return {"build": b, "rows": rows, "ready": len(rows) - len(need), "total": len(rows),
                "endo": sum(r.get("endo") or 0 for r in need), "next": need[0]["name"] if need else None,
                "incarnon": self._incarnon(b["item"])}

    def import_build(self, body):
        """Read a build pasted from Overframe (or a list of mod names) for the player to check and save."""
        if not self.game.ready:
            return {"error": "Game data is still loading. Try again in a moment."}
        return builds.parse_import(self.game, self.db["builds"], str(body.get("text") or ""))

    def find_builds(self, name):
        """Builds for any Warframe or weapon: credited guide builds, the coach's starter builds, and a link for more."""
        out = builds.find(self.game, self.db["builds"], name)
        if "item" in out:
            out["incarnon"] = self._incarnon(out["item"]["name"])
        return out

    def _incarnon(self, name):
        """A weapon's Incarnon: how to get it, this week's Steel Path Circuit, each evolution and where to do it."""
        hard = ((self.world.data or {}).get("circuit") or {}).get("hard")
        return builds.incarnon(self.db["incarnons"], name, hard)

    def lowest_prices(self, slugs):
        """Cheapest in-game seller for each item (unranked for mods and arcanes)."""
        out = {}
        for slug in slugs[:24]:
            m = self.game.market.get(slug)
            if not m:
                continue
            t = time.monotonic()
            out[slug] = self.price(slug, 0 if m.get("maxRank") else None)
            if time.monotonic() - t > 0.05:
                time.sleep(0.34)  # warframe.market allows about 3 requests a second
        return out

    def tierlist(self):
        """The tier lists, with a picture, trade link and cheaper version for each entry the game data knows."""
        data, g = self.db["tierlists"], self.game
        lists = {}
        for cat, rows in data["lists"].items():
            out = []
            for r in rows:
                r = dict(r)
                rec = g.items.get(r["name"].lower()) if g.ready else None
                if rec:
                    r.update(known=True, image=rec.get("image"), kind=rec["kind"])
                    if rec.get("effect"):
                        r["effect"] = rec["effect"]
                    slug = rec.get("slug")
                    if not slug and cat == "warframes":  # base Warframes can't be traded; their Prime sets can
                        prime = g.items.get(f'{r["name"]} prime'.lower()) or {}
                        slug = prime.get("slug")
                    if slug and slug in g.market:
                        r.update(slug=slug, buyName=g.market[slug]["name"])
                    alt = g.cheaper(r["name"])
                    if alt:
                        r["alt"] = alt
                elif g.ready:  # new gear the item data doesn't list yet can still open its builds
                    new = next((x for x in builds.unlisted(g, self.db["builds"], r["name"]) if x["name"] == r["name"]),
                               None)
                    if new:
                        r.update(builds=True, kind=new["kind"])
                out.append(r)
            lists[cat] = out
        return {"about": data["_about"], "lists": lists, "ready": g.ready}

    def _world_data(self):
        """The world state, with Tau fissure nodes named ("Coral (Perita)") once the item data knows their codes."""
        wd = self.world.data or {}
        if not any(f.get("code") for f in wd.get("fissures") or []):
            return wd
        named = [dict(f, node=self.game.node_label(f["code"]) or f["node"]) if f.get("code") else f
                 for f in wd["fissures"]]
        return dict(wd, fissures=named)

    def fissure_relics(self, tier):
        """Which relics of a fissure tier drop now, which are vaulted or back with Varzia, and what each fissure's node
        drops itself."""
        if not self.game.ready:
            return {"error": "Game data is still loading."}
        wd = self._world_data()
        va = wd.get("varzia") or {}
        out = self.game.relic_overview(tier, va.get("items") or [])
        out["resurgenceUntil"] = va.get("expiry")
        out["nodes"] = {f["node"]: self.game.node_relics(f["node"]) for f in wd.get("fissures") or [] if f.get("node")}
        return out

    def achievement_list(self, player=None, mr=None):
        return self.achievements.full((player or self.player).get("ach"), mr)

    def guide(self, gid):
        g = next((g for g in self.db["guides"]["guides"] if g["id"] == gid), None)
        if not g:
            return None
        g = copy.deepcopy(g)
        for s in g["steps"]:
            if s.get("node") and self.game.ready:
                name, _, planet = s["node"].partition("|")
                s["node_info"] = self.game.node(name, planet)
        return g

    def node_report(self, node_id=None, name=None):
        if not self.game.ready:
            return {"name": name}
        n = self.game.nodes_by_id.get(node_id or "") or (self.game.node(name) if name else None) or {"name": name}
        rewards = [dict(r) for r in self.game.node_drops.get(f'{n.get("name")}|{n.get("planet") or ""}'.lower(), [])]
        rewards.sort(key=lambda r: (r["rotation"] or "", -(r["chance"] or 0)))
        return dict(n, rewards=rewards[:24])

    # ---------- market helpers ----------
    def price(self, slug, rank=None, max_age=900):
        hit = self.prices.get((slug, rank))
        if hit and time.time() - hit[0] < max_age:
            return hit[1]
        p = market.lowest_price(slug, self.settings, rank)
        self.prices[(slug, rank)] = (time.time(), p)
        return p

    # ---------- rivens ----------
    def riven_weapons(self):
        try:
            return rivens.weapons(self.settings)
        except Exception as e:  # offline and nothing cached yet
            return {"error": f"Couldn't load warframe.market's riven weapons: {e}"}

    def riven_attributes(self):
        return rivens.attributes(self.db["rivens"], self.settings)

    def riven_report(self, body):
        """Grade a riven (its weapon, rank and traits) and price it from warframe.market."""
        traits = []
        for t in (body.get("traits") or [])[:4]:
            try:
                traits.append({"slug": str(t["slug"]), "value": float(t["value"]),
                               "positive": bool(t.get("positive", True))})
            except (KeyError, TypeError, ValueError):
                return {"error": "Every trait needs a stat and a number."}
        try:
            rank = int(body.get("rank", 8))
        except (TypeError, ValueError):
            rank = 8
        try:
            rolls = max(0, min(9999, int(body["rolls"]))) if body.get("rolls") not in (None, "") else None
        except (TypeError, ValueError):
            rolls = None
        try:
            return rivens.report(self.db["rivens"], self.settings, str(body.get("weapon") or ""), rank, traits, rolls)
        except Exception as e:  # warframe.market's weapon list couldn't load, for one
            store.log_error("riven report failed", e)
            return {"error": f"Couldn't check that riven: {e}"}

    def relic_report(self, name):
        if not name or not self.game.ready or name not in self.game.relics:
            return {"error": "Pick a relic first."}
        rel = self.game.relics[name]
        rewards = []
        for r in rel["rewards"]:
            slug = r.get("slug")
            p = self.price(slug) if slug else None
            ducats = (self.game.market.get(slug or "") or {}).get("ducats")
            rewards.append(dict(r, platinum=p, ducats=ducats))
        prices = {r["slug"]: r["platinum"] for r in rewards if r.get("slug")}
        best = max(rewards, key=lambda r: r["platinum"] or 0) if rewards else None
        ducats = {r["slug"]: r["ducats"] for r in rewards if r.get("slug")}
        return {"relic": name, "vaulted": rel["vaulted"],
                "rewards": sorted(rewards, key=lambda r: -(r["platinum"] or 0)),
                "value": self.game.relic_value(name, prices), "ducats": self.game.relic_value(name, ducats),
                "best": best and best["item"]}

    def _watcher(self):
        """Check watched items every 5 minutes while Warframe is running, and at once when an alert is added; tell
        the player when a price crosses their line. A buy alert names the cheapest seller in game, so the copy key
        can hand over the whisper. With the game closed nothing is asked (nobody can trade then, and warframe.market's
        servers serve every player): the first check comes within a minute of the game starting. Each copy of the
        app starts at its own random moment, so players' checks don't reach warframe.market at once."""
        from .winapp import game_running
        due = time.time() + random.uniform(30, 300)
        while not self._stop.is_set():
            asked = self._watch_now.wait(20)
            if self._stop.is_set():
                return
            if not asked and time.time() < due:
                continue
            with self.lock:
                watch = [dict(w) for w in self.player.get("watch") or []]
            if not asked and not (watch and game_running()):
                due = time.time() + 60  # nothing to check, or nobody to trade: look again in a minute
                continue
            due = time.time() + 300
            self._watch_now.clear()
            seen = {}
            for w in watch:  # network: outside the lock
                t = time.monotonic()
                try:
                    seen[w["slug"]] = self._watch_price(w)
                except Exception:
                    continue
                if time.monotonic() - t > 0.05:
                    time.sleep(0.34)  # warframe.market allows about 3 requests a second
            hits = []
            with self.lock:
                for w in self.player.get("watch") or []:
                    p, seller = seen.get(w["slug"], (None, None))
                    if p is None:
                        continue
                    hit, news = _price_news(w, p)
                    if news:
                        w["last_hit"] = p
                        hits.append((dict(w, last=p), seller))
                    elif not hit:
                        w.pop("last_hit", None)  # back over the line: the next dip alerts again
                    w["last"], w["checked"] = p, int(time.time())
                if watch:
                    store.save("player.json", self.player)
            for w, seller in hits:
                self._alert(w, seller)
            if watch:
                self.changed("watch")

    def _watch_price(self, w):
        """(price, seller): a buy alert looks at players selling in game right now; others use the usual lowest
        price."""
        if not w.get("below"):
            return self.price(w["slug"], w.get("rank"), max_age=240), None
        top = market.top_orders(w["slug"], self.settings, w.get("rank"))
        sells = sorted((o for o in top["sell"] if o["status"] == "ingame" and o.get("platinum") is not None),
                       key=lambda o: o["platinum"])
        return (sells[0]["platinum"], sells[0]) if sells else (None, None)

    def _alert(self, w, seller):
        if seller and w.get("below"):
            key = (self.settings.get("hotkeys") or {}).get("copy", "F10")
            self.deal = {"slug": w["slug"], "name": w["name"], "price": w["last"], "target": w["below"],
                         "seller": seller["name"], "at": time.time(),
                         "whisper": market.whisper(seller["name"], w["name"], w["last"], True, w.get("rank"))}
            if self.settings["notify"].get("watch", True):
                self.toast(f'{w["name"]} is {w["last"]}p from {seller["name"]} (your alert: {w["below"]}p). '
                           f"Press {key} in game to copy their whisper, then paste it in chat.", "market", True)
                self.broadcast("deal", dict(self.deal, key=key))  # after the toast: the HUD keeps this one panel
        elif self.settings["notify"].get("watch", True):
            line = f'buy at {w["below"]}p or less' if w.get("below") else f'sell at {w["above"]}p or more'
            self.toast(f'{w["name"]}: {w["last"]}p on warframe.market (your alert: {line}).', "market", True)

    def copy_deal(self):
        """The copy key: put the waiting deal's whisper on the clipboard. Runs only on the player's own key press."""
        d = self.deal
        if not d or time.time() - d["at"] > DEAL_FOR:
            self.toast("No price alert is waiting right now. Set one on the Market tab.", "info")
            return False
        from .winapp import set_clipboard
        if not set_clipboard(d["whisper"]):
            self.toast("Couldn't copy: another program is holding the clipboard. Press the key again.", "info")
            return False
        self.broadcast("deal", dict(d, copied=True))
        self.toast(f'Copied the whisper to {d["seller"]}. In game: open chat, paste it (Ctrl+V) and send.', "good")
        return True

    # ---------- the player's changes ----------
    def apply(self, op):
        """One small change from the UI. Validates every field (this is a trust boundary)."""
        kind = op.get("op")
        now = utcnow()
        result = {"ok": True}
        with self.lock:
            p = self.player
            if kind == "build_save":
                b = op.get("build") if isinstance(op.get("build"), dict) else {}
                item = str(b.get("item") or "").strip()[:80]
                if not item:
                    return {"error": "Pick a Warframe or weapon first."}

                def names(xs, n):
                    return [x.strip()[:80] for x in (xs if isinstance(xs, list) else [])[:n]
                            if isinstance(x, str) and x.strip()]

                rec = {"name": str(b.get("name") or item).strip()[:60], "item": item, "mods": names(b.get("mods"), 12),
                       "arcanes": names(b.get("arcanes"), 4), "forma": max(0, min(int(b.get("forma") or 0), 20)),
                       "reactor": bool(b.get("reactor")), "from": str(b.get("from") or "").strip()[:160] or None,
                       "url": (b["url"][:500] if isinstance(b.get("url"), str) and b["url"].startswith("https://")
                               else None),
                       "source": b.get("source") if b.get("source") in BUILD_SOURCES else None}
                parts = set([item, "Forma", "Orokin Reactor", "Orokin Catalyst"] + rec["mods"] + rec["arcanes"])
                old = next((x for x in p["builds"] if x["id"] == b.get("id")), None)
                same = None if b.get("id") else next((x for x in p["builds"] if _same_build(x, rec)), None)
                if old:
                    old.update(rec)
                    old["have"] = [h for h in old.get("have", []) if h in parts]
                elif same:
                    old = same
                else:
                    if len(p["builds"]) >= 100:
                        return {"error": "That's a lot of builds: remove one first."}
                    old = dict(rec, id=uuid.uuid4().hex[:8], added=iso(now), have=[])
                    p["builds"].append(old)
                old["have"] = sorted(set(old["have"]) | {h for h in names(b.get("have"), 40) if h in parts})
                old["edited"] = iso(now)
                result["id"] = old["id"]
            elif kind == "build_remove":
                p["builds"] = [x for x in p["builds"] if x["id"] != op.get("id")]
                p["goals"] = [g for g in p["goals"] if g.get("build") != op.get("id")]
            elif kind == "build_have":
                b = next((x for x in p["builds"] if x["id"] == op.get("id")), None)
                part = str(op.get("part") or "").strip()[:80]
                if not b or not part:
                    return {"error": "No such build."}
                have = set(b.get("have") or [])
                (have.add if op.get("value") else have.discard)(part)
                b["have"] = sorted(have)[:40]
            elif kind == "set_mr":
                v = op.get("value")
                p["mr"] = None if v in (None, "") else max(0, min(40, int(v)))
            elif kind == "quest":
                qid = str(op.get("id"))
                if any(q["id"] == qid for q in self.db["quests"]["quests"]):
                    v = op.get("value")
                    if v is None:
                        p["quests"].pop(qid, None)
                    else:
                        p["quests"][qid] = bool(v)
            elif kind in ("flag", "standing", "owned"):
                bucket = {"flag": "flags", "standing": "standing", "owned": "owned"}[kind]
                key = str(op.get("id"))[:80]
                if op.get("value") in (None, False):
                    p[bucket].pop(key, None)
                else:
                    p[bucket][key] = op["value"] if isinstance(op["value"], (bool, str, int)) else True
            elif kind == "task":
                key, tid = str(op.get("key")), str(op.get("id"))
                lst = p["done"].setdefault(key, [])
                if op.get("value") and tid not in lst:
                    lst.append(tid)
                elif not op.get("value") and tid in lst:
                    lst.remove(tid)
                self._prune_done(now)
            elif kind == "goal_add":
                goal = {"id": uuid.uuid4().hex[:8], "added": iso(now), "pinned": bool(op.get("pinned", True))}
                if op.get("guide") and any(g["id"] == op["guide"] for g in self.db["guides"]["guides"]):
                    goal["guide"] = op["guide"]
                elif op.get("achievement"):
                    goal["achievement"] = str(op["achievement"])[:40]
                elif op.get("item"):
                    goal["item"] = str(op["item"])[:120]
                elif op.get("build") and any(b["id"] == op["build"] for b in p["builds"]):
                    goal["build"] = op["build"]
                else:
                    return {"error": "Nothing to add."}
                same = next((g for g in p["goals"]
                             if g.get("guide") == goal.get("guide") and g.get("item") == goal.get("item")
                             and g.get("achievement") == goal.get("achievement")
                             and g.get("build") == goal.get("build")), None)
                if not same:
                    p["goals"].append(goal)
                p["next_id"] = f"goal:{(same or goal)['id']}"  # a goal you just chose becomes your next step
            elif kind == "ach":
                api = str(op.get("id"))[:40]
                if op.get("value"):
                    p["ach"][api] = True
                else:
                    p["ach"].pop(api, None)
            elif kind == "goal_remove":
                p["goals"] = [g for g in p["goals"] if g["id"] != op.get("id")]
            elif kind == "goal_move":
                ids = [str(i) for i in op.get("order") or []]
                p["goals"].sort(key=lambda g: ids.index(g["id"]) if g["id"] in ids else 999)
            elif kind == "goal_pin":
                for g in p["goals"]:
                    if g["id"] == op.get("id"):
                        g["pinned"] = bool(op.get("value"))
            elif kind == "step":
                gid, idx = str(op.get("guide")), int(op.get("index", -1))
                g = next((g for g in self.db["guides"]["guides"] if g["id"] == gid), None)
                if not g or not 0 <= idx < len(g["steps"]):
                    return {"error": "No such guide step."}
                steps = p["guide_progress"].setdefault(gid, [])
                if op.get("value") and idx not in steps:
                    steps.append(idx)
                elif not op.get("value") and idx in steps:
                    steps.remove(idx)
            elif kind == "guide_reset":
                p["guide_progress"].pop(str(op.get("guide")), None)
            elif kind == "next":  # "make this my next step": the HUD and F7 follow it too
                p["next_id"] = str(op["id"])[:200] if op.get("id") else None
            elif kind == "dismiss":
                if p.get("next_id") == op.get("id"):
                    p["next_id"] = None
                hours = op.get("hours")
                p["dismissed"][str(op.get("id"))[:200]] = (
                    "forever" if hours is None else iso(now + dt.timedelta(hours=max(0.0, min(8760.0, float(hours))))))
            elif kind == "undismiss_all":
                p["dismissed"] = {}
            elif kind == "watch_add":
                slug = str(op.get("slug"))
                if slug not in self.game.market:
                    return {"error": "Unknown item."}
                try:
                    below, above = (int(op[k]) if op.get(k) not in (None, "", 0) else None for k in ("below", "above"))
                except (TypeError, ValueError):
                    return {"error": "Enter a price in platinum."}
                if (below is None) == (above is None) or not 1 <= (below or above) <= 100_000:
                    return {"error": "Set one price between 1 and 100,000 platinum."}
                p["watch"] = [w for w in p["watch"] if w["slug"] != slug]
                p["watch"].append({"slug": slug, "name": self.game.market[slug]["name"], "below": below, "above": above,
                                   "rank": int(op["rank"]) if op.get("rank") not in (None, "") else
                                   (0 if self.game.market[slug].get("maxRank") else None)})
                self._watch_now.set()
            elif kind == "watch_remove":
                p["watch"] = [w for w in p["watch"] if w["slug"] != op.get("slug")]
                if self.deal and self.deal["slug"] == op.get("slug"):
                    self.deal = None
            elif kind == "relic":
                p["relic"] = op.get("value") if op.get("value") in self.game.relics else None
            elif kind == "onboarded":
                p["onboarded"] = True
            elif kind == "seen_version":
                p["seen_version"] = VERSION
            elif kind == "reset_all":  # progress only: setup, What's new and the price watchlist stay
                keep = {k: p.get(k) for k in ("onboarded", "seen_version", "watch", "relic", "builds")}
                self.player = copy.deepcopy(DEFAULT_PLAYER) | keep
            else:
                return {"error": f"Unknown change: {kind}"}
            store.save("player.json", self.player)
        self.changed("player")
        return result

    def _prune_done(self, now):
        """Keep only this week's and today's ticks so the file never grows."""
        from .world import daily_key, weekly_key
        keep_d, keep_w = "D" + daily_key(now), weekly_key(now)
        self.player["done"] = {k: v for k, v in self.player["done"].items()
                               if v and (k in (keep_d, keep_w) or k[0] in "SBVNA")}
        if len(self.player["done"]) > 40:
            self.player["done"] = dict(list(self.player["done"].items())[-40:])

    def set_settings(self, patch):
        with self.lock:
            old = self.settings
            new = copy.deepcopy(old)
            for k, v in (patch or {}).items():
                if k not in SETTING_TYPES or not isinstance(v, SETTING_TYPES[k]):
                    continue
                new[k] = {**new[k], **v} if isinstance(new.get(k), dict) and isinstance(v, dict) else v
            new["scale"] = max(0.75, min(1.5, float(new["scale"])))
            new["session_minutes"] = max(10, min(600, int(new["session_minutes"])))
            new["next_count"] = max(3, min(20, int(new["next_count"])))
            if new["start_view"] not in START_VIEWS:
                new["start_view"] = old.get("start_view", "coach")
            try:
                new["hud"]["size"] = max(0.7, min(1.6, float(new["hud"].get("size", 1.0))))
            except (TypeError, ValueError):
                new["hud"]["size"] = old["hud"].get("size", 1.0)
            if new["hud"].get("fade") not in ("fast", "normal", "slow"):
                new["hud"]["fade"] = old["hud"].get("fade", "normal")
            new["hud"]["opacity"] = max(0.3, min(1.0, float(new["hud"].get("opacity", 0.94))))
            pos = new["hud"].get("pos")
            if pos is not None and not (isinstance(pos, list) and len(pos) == 2
                                        and all(type(x) is int and abs(x) < 100_000 for x in pos)):
                new["hud"].pop("pos")
            new["hotkeys"] = _hotkeys(old["hotkeys"], new["hotkeys"])
            for group in ("hud", "notify", "travel"):
                for key, value in list(new[group].items()):
                    default = DEFAULT_SETTINGS[group].get(key)
                    if isinstance(default, bool) and not isinstance(value, bool):
                        new[group][key] = old[group].get(key, default)
            if new["accent"] is not None and not re.fullmatch(r"#[0-9a-fA-F]{6}", new["accent"]):
                new["accent"] = old["accent"]
            new["avoid"] = [a for a in new["avoid"] if isinstance(a, str)][:100]
            self.settings = new
            store.save("settings.json", new)
        if (new["read_log"], new["eelog_path"]) != (old["read_log"], old["eelog_path"]):
            self.log.configure(new["eelog_path"], new["read_log"])
        if self.window:
            self.window.apply_settings(new)
        self.changed("settings")
        return {"ok": True}


START_VIEWS = ("coach", "today", "guides", "find", "builds", "tiers", "market", "achievements", "progress", "world")
HOTKEYS = [f"F{i}" for i in range(1, 12)]  # not F12: Windows keeps it for debuggers
DEAL_FOR = 1800  # seconds a price alert's seller stays worth whispering (orders change fast)


def _hotkeys(old, new):
    """Valid F-keys only, one per action: taking a key another action uses hands that action your old key."""
    out = {a: (k if k in HOTKEYS else old.get(a)) for a, k in new.items() if a in DEFAULT_SETTINGS["hotkeys"]}
    for a, k in list(out.items()):
        if k != old.get(a):
            for b in out:
                if b != a and out[b] == k:
                    out[b] = old.get(a)
    return out
