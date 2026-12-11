"""Warframe's Steam achievements: what you have (read from Steam's local cache), what's missing, and how to get each.

Steam keeps every game's achievement list and your unlocks in `<Steam>/appcache/stats/` as binary KeyValues files.
They are read locally; nothing is sent anywhere. Global unlock rates come from Steam's public API (no key needed).
"""
import json
import re
import struct
import threading
import time
from pathlib import Path

from . import net, store

APP = "230410"
DB = Path(__file__).resolve().parent.parent / "db"
ICON = "https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/230410/"
RATES = ("https://api.steampowered.com/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v0002/"
         "?gameid=230410&format=json")
MR_NAMES = ["Initiate", "Silver Initiate", "Gold Initiate", "Novice", "Silver Novice", "Gold Novice",
            "Disciple", "Silver Disciple", "Gold Disciple", "Seeker", "Silver Seeker", "Gold Seeker",
            "Hunter", "Silver Hunter", "Gold Hunter", "Eagle", "Silver Eagle", "Gold Eagle",
            "Tiger", "Silver Tiger", "Gold Tiger", "Dragon", "Silver Dragon", "Gold Dragon",
            "Sage", "Silver Sage", "Gold Sage", "Master", "Middle Master", "True Master"]
QUEST_OF = {"The War Within": "war_within", "Saya's Vigil": "sayas_vigil", "The Sacrifice": "sacrifice",
            "Some Assembly Required": "rising_tide", "Egg Timer": "kubrow"}
# Cheap, easy-to-get weapons per class (credits blueprints or early drops), for the weapon-class achievements.
EASY = {
    "Rifle": ["Braton", "Burston", "Gorgon", "Karak", "Grakata", "Latron"],
    "Shotgun": ["Boar", "Hek", "Strun", "Sobek"],
    "Bow": ["Paris", "Cernos", "Dread", "Daikyu"],
    "Pistol": ["Lato", "Lex", "Vasto", "Furis", "Aklato", "Bronco"],
    "Boomerang": ["Kunai", "Hikou", "Castanas", "Spira", "Despair"],
    "Longsword": ["Skana", "Dual Skana", "Cronus", "Heat Sword", "Jaw Sword", "Pangolin Sword"],
    "Dagger": ["Ceramic Dagger", "Heat Dagger", "Dark Dagger", "Dual Ichor"],
    "Heavy": ["Fragor", "Scindo", "Gram", "Jat Kittag"],
    "Scythe": ["Bo", "Orthos", "Amphis", "Tonbo"],
    "Gauntlets": ["Furax", "Kogake", "Obex", "Tekko", "Ankyros"],
    "Sentinels": ["Taxon", "Dethcube", "Carrier", "Shade", "Wyrm", "Djinn", "Diriga", "Helios"],
}


# ---------- Steam's binary KeyValues ----------
def parse_kv(buf, i=0):
    """Binary KeyValues: type byte, NUL-terminated key, value; 0x08 ends a block."""
    out = {}
    while i < len(buf):
        t = buf[i]
        i += 1
        if t == 8:
            return out, i
        end = buf.index(b"\0", i)
        key = buf[i:end].decode("utf-8", "replace")
        i = end + 1
        if t == 0:
            out[key], i = parse_kv(buf, i)
        elif t == 1:
            end = buf.index(b"\0", i)
            out[key] = buf[i:end].decode("utf-8", "replace")
            i = end + 1
        elif t in (2, 4, 6):
            out[key] = struct.unpack_from("<i", buf, i)[0]
            i += 4
        elif t == 3:
            out[key] = struct.unpack_from("<f", buf, i)[0]
            i += 4
        elif t in (7, 10):
            out[key] = struct.unpack_from("<Q", buf, i)[0]
            i += 8
        else:
            raise ValueError(f"unknown KeyValues type {t} at byte {i}")
    return out, i


def steam_dir():
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam") as k:
            return Path(winreg.QueryValueEx(k, "SteamPath")[0])
    except OSError:
        return None


def read_steam(base=None):
    """(achievements, unlock info, stats file mtime) from Steam's cache, or (None, None, None)."""
    base = base or steam_dir()
    stats = base / "appcache" / "stats" if base else None
    if not stats or not (stats / f"UserGameStatsSchema_{APP}.bin").exists():
        return None, None, None
    schema, _ = parse_kv((stats / f"UserGameStatsSchema_{APP}.bin").read_bytes())
    users = sorted(stats.glob(f"UserGameStats_*_{APP}.bin"), key=lambda p: p.stat().st_mtime, reverse=True)
    mine, mtime = {}, None
    if users:
        data, _ = parse_kv(users[0].read_bytes())
        mine, mtime = data.get("cache", data), users[0].stat().st_mtime
    achs = []
    for sid, st in (schema.get(APP, {}).get("stats") or {}).items():
        bits = st.get("bits") if isinstance(st, dict) else None
        if not bits:
            continue
        got = (mine.get(sid) or {}) if isinstance(mine.get(sid), dict) else {}
        times = got.get("AchievementTimes") or {}
        for bid, b in bits.items():
            disp = b.get("display", {})
            bit = int(b.get("bit", bid))
            achs.append({"api": b.get("name"), "name": disp.get("name", {}).get("english"),
                         "desc": disp.get("desc", {}).get("english"), "icon": disp.get("icon"),
                         "done": bool(int(got.get("data", 0)) >> bit & 1),
                         "when": times.get(str(bit)) or times.get(bid)})
    return achs, {"file": users[0].name if users else None}, mtime


# ---------- advice ----------
def steps_for(a, tips, mr=None):
    """Category and step-by-step text for one achievement."""
    name, desc = a["name"] or "", a["desc"] or ""
    t = tips.get(a["api"])
    if t:
        return dict(t)
    if name in MR_NAMES:
        rank = MR_NAMES.index(name) + 1
        need = 2500 * rank * rank
        now = f" You're at Mastery Rank {mr}." if mr is not None else ""
        return {"cat": "Mastery Rank", "mr": rank, "guide": "mastery",
                "steps": [f"Reach Mastery Rank {rank} ({need:,} mastery points).{now}",
                          "Earn mastery by ranking new Warframes, weapons and companions to 30 and clearing star chart "
                          "nodes (again on Steel Path).",
                          "When the bar is full, press the 'Mastery Rank Up' button at the top of the pause menu and "
                          "pass the test (one try a day)."]}
    m = re.match(r"Reach Rank (\d+) with any (?:(two|three|five) )?(.+?)\.?$", desc)
    if m:
        rank, count, what = int(m.group(1)), {"two": 2, "three": 3, "five": 5}.get(m.group(2), 1), m.group(3)
        what = re.sub(r"\s+weapons?$", "", what)
        key = next((k for k in EASY if k.lower() in what.lower()), None)
        easy = EASY.get(key) or []
        steps = [f"Level {count} different {what} {'weapons' if count > 1 else 'weapon'} to rank {rank}."
                 if "Sentinel" not in what
                 else f"Level {count} different Sentinels to rank {rank}." if count > 1
                 else f"Level a Sentinel to rank {rank}."]
        if easy:
            steps.append("Cheap ones to build: " + ", ".join(easy[:5]) + ".")
        steps.append("Fast leveling: Sanctuary Onslaught, or Hydron (Sedna) with a squad; see the leveling guide.")
        if count > 1:
            steps.append("Steam missed it although you qualify? Rank up any one more weapon of this class past that "
                         "rank: the check runs on rank-up.")
        return {"cat": "Weapon mastery", "guide": "leveling", "steps": steps, "find": easy[0] if easy else None}
    m = re.match(r"(?:Earn|Find|Build|Play for) ([\d,]+)", desc)
    if m:
        return {"cat": "Counters", "steps": [f"{desc} It counts up on its own as you play; only time inside missions "
                                             "counts for the hours ones."]}
    if desc.startswith("Reach Rank 2"):
        return {"cat": "Counters", "steps": ["Play your first mission or two after the tutorial."]}
    return {"cat": "Other", "steps": [desc]}


class Achievements:
    def __init__(self):
        self.lock = threading.RLock()
        try:
            data = json.loads((DB / "achievement_tips.json").read_text("utf-8"))
            self.tips, self.warning = data["tips"], data.get("warning")
        except (OSError, ValueError, KeyError) as e:
            store.log_error("achievement tips unreadable", e)
            self.tips, self.warning = {}, None
        self.bundled = json.loads((DB / "achievements_list.json").read_text("utf-8"))
        self.list, self.source, self.mtime, self.rates = None, None, None, {}
        self._rates_at, self._rates_err, self._steam_err = 0, False, False

    def refresh(self):
        """Re-read Steam's cache when it changed; fetch unlock rates once a day."""
        try:
            base = steam_dir()
            f = base / "appcache" / "stats" if base else None
            newest = (max((p.stat().st_mtime for p in f.glob(f"UserGameStats_*_{APP}.bin")), default=None)
                      if f and f.exists() else None)
            if self.list is None or newest != self.mtime:
                achs, _, mtime = read_steam(base)
                with self.lock:
                    self.list = achs
                    self.source = "steam" if achs else None
                    self.mtime = mtime
        except (OSError, ValueError) as e:
            if not self._steam_err:
                store.log_error("Steam achievements unreadable", e)
            self._steam_err = True
        if self.rates and time.time() - self._rates_at < 86400:
            return
        try:
            data, _ = net.cached_json(RATES, "steam_rates.json", 86400)
            self.rates = {x["name"]: float(x["percent"]) for x in data["achievementpercentages"]["achievements"]}
            self._rates_at, self._rates_err = time.time(), False
        except Exception as e:  # offline: try again on the next round, log it once
            if not self._rates_err:
                store.log_error(f"achievement rates unavailable: {e}")
            self._rates_err = True

    def summary(self, manual=None):
        achs = self.list if self.list else [dict(a, done=bool((manual or {}).get(a["api"]))) for a in self.bundled]
        done = sum(a["done"] for a in achs)
        return {"source": self.source or "manual", "total": len(achs), "done": done}

    def detected_mr(self):
        """Exact Mastery Rank from the highest rank achievement unlocked (Steam only)."""
        if not self.list:
            return None
        ranks = [MR_NAMES.index(a["name"]) + 1 for a in self.list if a["done"] and a["name"] in MR_NAMES]
        return max(ranks) if ranks else 0

    def detected_quests(self):
        if not self.list:
            return {}
        return {QUEST_OF[a["name"]]: True for a in self.list if a["done"] and a["name"] in QUEST_OF}

    def full(self, manual=None, mr=None):
        """Every achievement with done/rarity/category/steps, easiest missing first."""
        with self.lock:
            src = self.list or [dict(a, done=bool((manual or {}).get(a["api"])), when=None) for a in self.bundled]
        out = []
        for a in src:
            info = steps_for(a, self.tips, mr)
            out.append({"api": a["api"], "name": a["name"], "desc": a["desc"], "done": a["done"], "when": a.get("when"),
                        "icon": ICON + a["icon"] if a.get("icon") else None, "rate": self.rates.get(a["api"]),
                        "cat": info.get("cat", "Other"), "steps": info.get("steps", []), "guide": info.get("guide"),
                        "quest": info.get("quest"), "activity": info.get("activity"), "node": info.get("node"),
                        "find": info.get("find"), "link": info.get("link"), "mr": info.get("mr")})
        out.sort(key=lambda a: (a["done"], -(a["rate"] if a["rate"] is not None else -1)))
        return {"source": self.source or "manual", "warning": self.warning, "items": out,
                "total": len(out), "done": sum(a["done"] for a in out)}
