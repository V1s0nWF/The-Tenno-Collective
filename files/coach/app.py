"""Holds the coach's state, runs the background workers and applies the player's changes."""
import copy
import datetime as dt
import json
import queue
import re
import threading
import time
import uuid

from . import VERSION, WHATS_NEW, engine, market, store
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
    "particles": True, "images": True, "focus": "balanced", "session_minutes": 60, "avoid": [], "spoilers": False,
    "hud": {"enabled": True, "top": True, "opacity": 0.94, "next": True, "timers": True, "checklist": True,
            "location": True, "rewards": True, "hover": True, "tips": True, "keys": True},
    "frameless": True,
    "travel": {"enabled": False, "start": False},  # the macro: off until the player turns it on
    "hotkeys": {"hud": "F8", "panel": "F9", "route": "F7"},
    "platform": "pc", "crossplay": True, "read_log": True, "eelog_path": None,
    "notify": {"baro": True, "watch": True, "resets": True, "sound": False}, "clock24": True,
}
DEFAULT_PLAYER = {"mr": None, "quests": {}, "flags": {}, "standing": {}, "owned": {}, "goals": [], "done": {}, "ach": {},
                  "guide_progress": {}, "dismissed": {}, "watch": [], "relic": None, "onboarded": False,
                  "seen_version": None, "next_id": None}
SETTING_TYPES = {"theme": str, "accent": (str, type(None)), "motion": str, "density": str, "scale": (int, float),
                 "glass": bool, "particles": bool, "images": bool, "focus": str, "session_minutes": int, "avoid": list,
                 "spoilers": bool, "hud": dict, "hotkeys": dict, "platform": str, "crossplay": bool, "read_log": bool,
                 "eelog_path": (str, type(None)), "notify": dict, "clock24": bool, "frameless": bool, "travel": dict}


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
            if fired or minute != last_minute:
                self._dirty.clear()
                last_minute = minute
                try:
                    self.broadcast("state", self.snapshot())
                except Exception as e:
                    store.log_error("state build failed", e)
                self._stop.wait(0.3)

    def toast(self, text, kind="info", sticky=False):
        """A note in the coach window and, so you see it in game, in the HUD."""
        t = {"id": uuid.uuid4().hex[:8], "text": text, "kind": kind, "sticky": sticky, "at": time.time()}
        self.broadcast("toast", t)

    def world_changed(self):
        baro = (self.world.data or {}).get("baro") or {}
        if self._baro is not None and baro.get("active") and not self._baro and self.settings["notify"].get("baro", True):
            self.toast(f"Baro Ki'Teer just arrived at {baro.get('location')}. Bring Ducats and Credits.", "market", True)
        self._baro = bool(baro.get("active"))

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
            lines = ["Esc > Codex > Quests", f"Choose {q.get('name', c['title'])} and press Start.", q.get("start", "")]
        elif c.get("activity"):
            t = next((t for t in snap["tasks"] if t["id"] == c["activity"]), {})
            lines = [t.get("where", "")] + (t.get("detail") or [])[:3]
        elif c.get("guide"):
            g = self.guide(c["guide"]) or {}
            step = (g.get("steps") or [{}])[c.get("step") or 0]
            node = step.get("node_info")
            lines = [step.get("text", "")]
        elif c.get("item") and self.game.ready:
            src = next(iter(self.game.sources(c["item"])), None)
            if src and src["kind"] == "mission":
                node = src.get("node_info") or {"name": src["node"], "planet": src["planet"], "type": src["type"]}
                lines = [f"{src['type']}{', rotation ' + src['rotation'] if src.get('rotation') else ''}: {src.get('chance')}% per run"]
            elif src and src["kind"] == "relic":
                farm = (src.get("farm") or [None])[0]
                lines = [f"{src['label']} ({'vaulted: buy it or trade' if src.get('vaulted') else 'farmable'})"]
                if farm:
                    node = farm.get("node_info") or {"name": farm["node"], "planet": farm["planet"], "type": farm["type"]}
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
            lines = [f"Esc > Navigation > {node.get('planet')} > {node.get('name')}",
                     " · ".join(x for x in (node.get("type"), node.get("faction"), f"lv {lv[0]}-{lv[1]}" if lv[0] else "") if x)] + lines
        target = {"planet": node.get("planet"), "node": node.get("name"), "id": node.get("id")} if node else None
        return {"title": c["title"], "lines": [x for x in lines if x][:5], "target": target}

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
        if tr.get("enabled") and r.get("target"):
            if (self.log.snapshot().get("place") or "") != "Orbiter":
                self.toast("The travel macro starts from your Orbiter: follow the HUD directions from here.", "info")
                return r
            res = self.travel_to(r["target"], start=bool(tr.get("start")))
            self.toast(res["text"], "good" if res["ok"] else "info")
        return r

    def travel_to(self, target, start=False, skip_esc=False):
        if self.travel is None:
            from .travel import Travel
            self.travel = Travel(self)
        return self.travel.go(target.get("planet"), target.get("node"), target.get("id"), start=start, skip_esc=skip_esc,
                              say=lambda text: self.toast(text, "info"))

    # ---------- log events ----------
    def on_log(self, kind, data):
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
        if kind in ("login", "quest", "mr", "starxp", "level", "loaded", "restart", "rewards", "end", "arcanes"):
            self.changed("log")

    # ---------- the full picture for the UI ----------
    def snapshot(self):
        now = utcnow()
        with self.lock:
            player = copy.deepcopy(self.player)
            settings = copy.deepcopy(self.settings)
        log = self.log.snapshot()
        wd = self.world.data or {}
        steam = {"mr": self.achievements.detected_mr(), "quests": self.achievements.detected_quests()}
        pv = engine.player_view(player, log, self.db, steam)
        task_list = engine.tasks(pv, player, wd, self.db, settings, now)
        achs = {a["api"]: a for a in self.achievement_list(player, pv["mr"])["items"]}
        cards = engine.next_steps(pv, task_list, player, wd, self.db, settings, self.game, now, achs)
        guides = []
        for g in self.db["guides"]["guides"]:
            ok, missing = engine.check(g.get("requires"), pv, self.db)
            guides.append({k: g.get(k) for k in ("id", "title", "category", "summary", "minutes", "focus", "goal")}
                          | {"available": ok, "missing": missing,
                             "progress": len((player.get("guide_progress") or {}).get(g["id"], [])), "steps": len(g["steps"])})
        return {
            "version": self.version, "app": VERSION, "now": iso(now),
            "whatsNew": WHATS_NEW if player.get("seen_version") != VERSION else [],
            "settings": settings, "player": player,
            "view": {k: pv[k] for k in ("mr", "mr_known", "mr_band", "mr_source", "flags", "standing", "quests", "detected")},
            "log": log, "world": wd, "worldError": self.world.error, "worldFetched": self.world.fetched,
            "game": {"ready": self.game.ready, "error": self.game.error, "updated": self.game.updated},
            "tasks": task_list, "next": cards[:10], "plan": engine.session_plan(cards, settings.get("session_minutes", 60)),
            "progress": engine.progress(pv, self.db), "essentials": self.db["essentials"]["groups"],
            "missing": engine.missing_essentials(pv, self.db)[:12], "guides": guides,
            "focusLabels": engine.FOCUS_LABELS,
            "achievements": {"total": len(achs), "done": sum(a["done"] for a in achs.values()),
                             "source": self.achievements.source or "manual"},
            "update": dict(self.updater.status, off=self.updater.why_off()) if self.updater else {"state": "off"},
            "startup": _startup_enabled(),
            "hotkeysTaken": sorted(getattr(self.window, "taken", ())),
            "lastHotkey": getattr(self.window, "last_key", None),
            "travel": {"planets": self._chart_planets(), "last": getattr(self.travel, "last", None)},
            "goalLabels": {g["id"]: (next((x["title"] for x in self.db["guides"]["guides"] if x["id"] == g.get("guide")), None)
                                     or (f'Achievement: {achs[g["achievement"]]["name"]}' if g.get("achievement") in achs else None)
                                     or g.get("item") or "Goal") for g in player.get("goals") or []},
        }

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
        return {"relic": name, "vaulted": rel["vaulted"], "rewards": sorted(rewards, key=lambda r: -(r["platinum"] or 0)),
                "value": self.game.relic_value(name, prices), "best": best and best["item"]}

    def _watcher(self):
        """Check watched items every 5 minutes; tell the player when a price crosses their line."""
        while not self._stop.wait(20):
            if int(time.time()) % 300 > 25:
                continue
            with self.lock:
                watch = [dict(w) for w in self.player.get("watch") or []]
            if not watch:
                continue
            prices = {}
            for w in watch:  # network: outside the lock
                try:
                    prices[w["slug"]] = self.price(w["slug"], w.get("rank"), max_age=240)
                except Exception:
                    continue
            hits = []
            with self.lock:
                for w in self.player.get("watch") or []:
                    p = prices.get(w["slug"])
                    if p is None:
                        continue
                    hit = (w.get("below") and p <= w["below"]) or (w.get("above") and p >= w["above"])
                    if hit and w.get("last_hit") != p:
                        w["last_hit"] = p
                        hits.append(dict(w))
                    elif not hit:
                        w.pop("last_hit", None)  # back over the line: the next dip alerts again
                    w["last"] = p
                store.save("player.json", self.player)
            if self.settings["notify"].get("watch", True):
                for w in hits:
                    line = f'under {w["below"]}' if w.get("below") else f'over {w["above"]}'
                    self.toast(f'{w["name"]}: {w["last"]}p on warframe.market (your line: {line}).', "market", True)
            self.changed("watch")

    # ---------- the player's changes ----------
    def apply(self, op):
        """One small change from the UI. Validates every field (this is a trust boundary)."""
        kind = op.get("op")
        now = utcnow()
        with self.lock:
            p = self.player
            if kind == "set_mr":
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
                else:
                    return {"error": "Nothing to add."}
                same = next((g for g in p["goals"] if g.get("guide") == goal.get("guide") and g.get("item") == goal.get("item")
                             and g.get("achievement") == goal.get("achievement")), None)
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
                p["dismissed"][str(op.get("id"))[:200]] = ("forever" if hours is None else
                                                           iso(now + dt.timedelta(hours=max(0.0, min(8760.0, float(hours))))))
            elif kind == "undismiss_all":
                p["dismissed"] = {}
            elif kind == "watch_add":
                slug = str(op.get("slug"))
                if slug not in self.game.market:
                    return {"error": "Unknown item."}
                p["watch"] = [w for w in p["watch"] if w["slug"] != slug]
                p["watch"].append({"slug": slug, "name": self.game.market[slug]["name"],
                                   "below": int(op["below"]) if op.get("below") else None,
                                   "above": int(op["above"]) if op.get("above") else None,
                                   "rank": int(op["rank"]) if op.get("rank") not in (None, "") else
                                   (0 if self.game.market[slug].get("maxRank") else None)})
            elif kind == "watch_remove":
                p["watch"] = [w for w in p["watch"] if w["slug"] != op.get("slug")]
            elif kind == "relic":
                p["relic"] = op.get("value") if op.get("value") in self.game.relics else None
            elif kind == "onboarded":
                p["onboarded"] = True
            elif kind == "seen_version":
                p["seen_version"] = VERSION
            elif kind == "reset_all":  # progress only: setup, What's new and the price watchlist stay
                keep = {k: p.get(k) for k in ("onboarded", "seen_version", "watch", "relic")}
                self.player = copy.deepcopy(DEFAULT_PLAYER) | keep
            else:
                return {"error": f"Unknown change: {kind}"}
            store.save("player.json", self.player)
        self.changed("player")
        return {"ok": True}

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
            new["hud"]["opacity"] = max(0.3, min(1.0, float(new["hud"].get("opacity", 0.94))))
            pos = new["hud"].get("pos")
            if pos is not None and not (isinstance(pos, list) and len(pos) == 2
                                        and all(type(x) is int and abs(x) < 100_000 for x in pos)):
                new["hud"].pop("pos")
            new["hotkeys"] = _hotkeys(old["hotkeys"], new["hotkeys"])
            self.settings = new
            store.save("settings.json", new)
        if (new["read_log"], new["eelog_path"]) != (old["read_log"], old["eelog_path"]):
            self.log.configure(new["eelog_path"], new["read_log"])
        if self.window:
            self.window.apply_settings(new)
        self.changed("settings")
        return {"ok": True}


HOTKEYS = [f"F{i}" for i in range(1, 12)]  # not F12: Windows keeps it for debuggers


def _hotkeys(old, new):
    """Valid F-keys only, one per action: taking a key another action uses hands that action your old key."""
    out = {a: (k if k in HOTKEYS else old.get(a)) for a, k in new.items() if a in DEFAULT_SETTINGS["hotkeys"]}
    for a, k in list(out.items()):
        if k != old.get(a):
            for b in out:
                if b != a and out[b] == k:
                    out[b] = old.get(a)
    return out
