"""Reads Warframe's EE.log (the text log the game writes) to learn what the player is doing.

Only the log file is read: never game memory, network traffic or other game files.
Patterns were checked against a real 2026-12 log; the reward-screen and mission-end lines are the
ones WFInfo's open-source code watches.
"""
import os
import re
import threading
import time
from pathlib import Path

from . import store

DEFAULT_PATH = Path(os.environ.get("LOCALAPPDATA", "")) / "Warframe" / "EE.log"

RX = [
    ("login", re.compile(r"Sys \[Info\]: Logged in (\S+)")),
    ("quest", re.compile(r"\[QUEST\] Checking for quest of faction (\S+) -- (true|false)")),
    # A quest's chapters log their stages; the end-of-quest screen follows its last stage within seconds (2026-12-11
    # log)
    ("stage", re.compile(r"LotusProfileData::CompleteQuestStage (\S+) stage (\d+)")),
    ("questend", re.compile(r"Created /Lotus/Interface/EndOfQuest\.swf")),
    ("mr", re.compile(r"OnMasteryIconReady1\(Loaded: .*?/Rank(\d+)to(\d+)")),
    ("starxp", re.compile(r"Mission progress XP: (\d+)")),
    ("arcanes", re.compile(r"User has (\d+) maxed arcanes \| user has (\d+) upgrades overall")),
    ("level", re.compile(r"ServerFramework:OpenLevel - (\S+)")),
    ("hover", re.compile(r"MapRedux::NodeRollOver (\S+) - (.+?)\s*$")),
    ("rewards", re.compile(r"Pause countdown done|Got rewards")),
    ("end", re.compile(r"MatchingService::EndSession|Relic timer closed")),
    ("clock", re.compile(r"Current time: .*\[UTC: (.+?)\]")),
]
# When a mission loads, the game lists what the player brought: Warframe, weapons and companion, each followed by its
# mods and arcanes (checked against a real 2026-12 log). The first list after a level opens is the player's own.
CTX_START = "Server::LoadClient: Context objects:"
CTX_LINE = re.compile(r"Game \[Info\]: (/Lotus/\S+)\s*$")
LOADOUT_PATHS = ("/Lotus/Powersuits/", "/Lotus/Weapons/", "/Lotus/Upgrades/Mods/", "/Lotus/Upgrades/CosmeticEnhancers/",
                 "/Lotus/Types/Game/", "/Lotus/Types/Sentinels/", "/Lotus/Types/Friendly/Pets/")
# Tau hubs by their level file's name (the log showed "CasinoHub"; DE's notes: "the Lastbloom Lounge, Fornax's casino")
TAU_HUBS = {"casinohub": "Lastbloom Lounge (Fornax)"}


def place_of(level_path):
    p = level_path.lower()
    if "playership" in p:
        return "Orbiter"
    if "/clan" in p or "dojo" in p:
        return "Clan Dojo"
    if "/hub/" in p or "relay" in p:
        return "Relay or hub"
    if "eidolon" in p or "plains" in p:
        return "Plains of Eidolon"
    if "orbvallis" in p or "solaris" in p or ("venus" in p and "openworld" in p):
        return "Orb Vallis"
    if "deimos" in p or "infestedmicroplanet" in p:
        return "Deimos"
    if "duviri" in p:
        return "Duviri"
    parts = [x for x in level_path.split("/") if x]
    name = parts[-1].split(".")[0] if parts else level_path
    if not re.search(r"[a-z]{3}", name) and len(parts) > 1:
        name = parts[-2]  # generated levels have code names (DjAQ.lp): their folder says where you are
    words = re.sub(r"(?<=[a-z])(?=[A-Z0-9])|(?<=[0-9])(?=[A-Z])", " ", name)
    if re.search(r"(?<!con)quest", p):  # JadeShadowsPart2Quest/... too
        # the folder says "QuestStage01TheDoctorIsIn": keep the place, drop the noise (the app names the quest itself)
        return f"Quest ({re.sub(r'^Quest\s+|\bStage\s*\d+\s*', '', words).strip() or words})"
    if name.lower() in TAU_HUBS:
        return TAU_HUBS[name.lower()]
    if name.lower().endswith("hub"):  # a hub the coach has no name for yet: still not a mission
        return f"Hub ({re.sub(r'\s*Hub$', '', words) or words})"
    return f"Mission ({words})"


def _secs(line):
    """The game's own clock at the start of every EE.log line (seconds since it started)."""
    try:
        return float(line.split(" ", 1)[0])
    except ValueError:
        return None


class LogWatcher:
    def __init__(self, path=None, on_event=None):
        self.path = Path(path) if path else DEFAULT_PATH
        self.on_event = on_event or (lambda kind, data: None)
        self.state = self._fresh()
        self.lock = threading.RLock()
        self._pos = 0
        self._buf = b""
        self._first = True
        self._stop = threading.Event()
        self.enabled = True
        self._pending = None
        self._ctx, self._ctx_taken = None, False  # a loadout list being read; one list per level

    def configure(self, path=None, enabled=True):
        """Settings changed: read another file, or stop/start reading. Applied by the reader thread."""
        self._pending = (Path(path) if path else DEFAULT_PATH, bool(enabled))

    @staticmethod
    def _fresh():
        return {"found": False, "name": None, "quests": {}, "mr_band": None, "star_xp": None, "maxed_arcanes": None,
                "upgrades": None, "place": None, "level": None, "hover": None, "last_rewards": None,
                "last_end": None, "missions": 0, "session_start": None, "updated": None, "loadout": None,
                "quest_now": None, "quest_done": None}

    def snapshot(self):
        with self.lock:
            return dict(self.state, quests=dict(self.state["quests"]), path=str(self.path))

    def feed(self, line, now=None):
        """Parse one log line; returns (kind, data) for lines that matter."""
        if self._ctx is not None:
            m = CTX_LINE.search(line)
            if m:
                if m.group(1).startswith(LOADOUT_PATHS) and len(self._ctx) < 400:
                    self._ctx.append(m.group(1))
                return None
            got = self._end_ctx(now)
            return self._match(line, now) or (("loadout", ()) if got else None)
        if CTX_START in line:
            self._ctx = None if self._ctx_taken else []
            return None
        return self._match(line, now)

    def _end_ctx(self, now):
        paths, self._ctx = self._ctx, None
        if not any(p.startswith("/Lotus/Powersuits/") and "/Operator/" not in p for p in paths):
            return False  # the Orbiter and hubs list no Warframe
        with self.lock:
            self.state["loadout"] = {"at": now or time.time(), "paths": paths}
        self._ctx_taken = True
        return True

    def _match(self, line, now):
        for kind, rx in RX:
            m = rx.search(line)
            if not m:
                continue
            with self.lock:
                st = self.state
                st["updated"] = now or time.time()
                if kind == "login":
                    st["name"] = m.group(1)
                elif kind == "quest":
                    st["quests"][m.group(1)] = m.group(2) == "true"
                elif kind == "mr" and not st["mr_band"]:
                    st["mr_band"] = [int(m.group(1)), int(m.group(2))]
                elif kind == "starxp":
                    st["star_xp"] = int(m.group(1))
                elif kind == "arcanes":
                    st["maxed_arcanes"], st["upgrades"] = int(m.group(1)), int(m.group(2))
                elif kind == "level":
                    self._ctx_taken = False
                    st["level"] = m.group(1)
                    st["place"] = place_of(m.group(1))
                    if st["place"].startswith("Mission"):
                        st["missions"] += 1
                elif kind == "hover":
                    st["hover"] = {"id": m.group(1), "name": m.group(2).title(), "at": now or time.time()}
                elif kind == "rewards":
                    st["last_rewards"] = now or time.time()
                elif kind == "end":
                    st["last_end"] = now or time.time()
                elif kind == "clock":
                    st["session_start"] = m.group(1)
                elif kind == "stage":
                    st["quest_now"] = (m.group(1), _secs(line))
                elif kind == "questend":
                    cur, t = st["quest_now"], _secs(line)
                    # an end screen long after the last stage is a replayed ending, not a quest just finished
                    if not cur or (t is not None and cur[1] is not None and t - cur[1] > 300):
                        return None
                    st["quests"][cur[0]] = True
                    st["quest_done"] = cur[0]
            return kind, m.groups()
        return None

    def poll(self):
        """Read whatever the game added since last time. Returns the events seen."""
        try:
            size = self.path.stat().st_size
        except OSError:
            with self.lock:
                self.state["found"] = False
            return []
        events = []
        if size < self._pos:  # the game restarted and began a new log
            with self.lock:
                self.state = self._fresh()
            self._pos, self._buf, self._first = 0, b"", False
            self._ctx, self._ctx_taken = None, False
            events.append(("restart", ()))
        if size == self._pos:
            with self.lock:
                self.state["found"] = True
            return events
        with open(self.path, "rb") as f:
            f.seek(self._pos)
            chunk = f.read(size - self._pos)
            self._pos += len(chunk)
        data = self._buf + chunk
        lines = data.split(b"\n")
        self._buf = lines.pop()
        initial, self._first = self._first, False
        for raw in lines:
            ev = self.feed(raw.decode("utf-8", "replace"))
            if ev:
                events.append(ev)
        with self.lock:
            self.state["found"] = True
        # On the first read of an old log, report the state once instead of replaying every line.
        return [("loaded", ())] if initial else events

    def run(self, interval=0.5):
        while not self._stop.is_set():
            pending, self._pending = self._pending, None
            if pending:
                with self.lock:
                    self.path, self.enabled = pending
                    self.state = self._fresh()
                self._pos, self._buf, self._first = 0, b"", True
                self._ctx, self._ctx_taken = None, False
                self.on_event("restart", ())
            try:
                if self.enabled:
                    for kind, data in self.poll():
                        self.on_event(kind, data)
            except Exception as e:
                store.log_error("EE.log read failed", e)
                self._stop.wait(5)
            self._stop.wait(interval)

    def stop(self):
        self._stop.set()
