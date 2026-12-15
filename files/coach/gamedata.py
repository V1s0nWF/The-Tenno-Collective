"""Game data: items, drop locations, relics, star chart nodes and market names.

Downloaded from community mirrors of DE's own data (WFCD warframe-items, the parsed official
drop tables, warframe.market's item list), cached for days, indexed in memory.
"""
import json
import re
import threading
import time
import urllib.error
from pathlib import Path

from . import market, net, store

WFCD = "https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/{}.json"
DROPS = "https://drops.warframestat.us/data/all.slim.json"
SOLNODES = "https://raw.githubusercontent.com/WFCD/warframe-worldstate-data/master/data/solNodes.json"
WFM_ITEMS = "https://api.warframe.market/v2/items"
IMG = "https://cdn.warframestat.us/img/"
WFM_IMG = "https://warframe.market/static/assets/"
MASTERABLE = ["Warframes", "Primary", "Secondary", "Melee", "Sentinels", "SentinelWeapons", "Pets",
              "Archwing", "Arch-Gun", "Arch-Melee"]
DAY = 86400
PART_WORDS = {"Blueprint", "Chassis", "Neuroptics", "Systems", "Barrel", "Receiver", "Stock", "Blade", "Blades",
              "Handle", "Hilt", "Guard", "Grip", "String", "Upper Limb", "Lower Limb", "Link", "Ornament", "Pouch",
              "Stars", "Head", "Gauntlet", "Disc", "Boot", "Carapace", "Cerebrum", "Harness", "Wings", "Band",
              "Buckle", "Chain", "Motor", "Casing", "Engine", "Capsule", "Weapon Pod", "Heatsink", "Core",
              "Left Gauntlet", "Right Gauntlet"}
# The node may hold brackets ("The Index: Endurance (High Risk)") and Tau's places can lack the type ("Fornax/Survival")
PLACE_RE = re.compile(r"^(?P<planet>[^/]+)/(?P<node>.+?)"  # Planet/Node
                      r"(?: \((?:<b>)?(?P<type>[^<)]+)(?:</b>)?\))?"  # (Type), sometimes in <b> tags
                      r"(?:, Rotation (?P<rot>[A-Z]))?$")  # , Rotation A
RELIC_RE = re.compile(r"^(Lith|Meso|Neo|Axi|Requiem|Vanguard) \w+ Relic(?: \((\w+)\))?$")
REFINE = {None: "Intact", "Exceptional": "Exceptional", "Flawless": "Flawless", "Radiant": "Radiant"}
# An Intact relic's reward chance gives its tier; the drop tables' own rarity labels don't (25.33% rows say "Uncommon"),
# and since 2026-12 neither do WFCD's relic rewards
RELIC_TIER = {25.33: "Common", 11.0: "Uncommon", 2.0: "Rare"}


def _relic_tier(chance, label):
    """A relic reward's tier from its Intact chance; the label only when the chance isn't one of the three."""
    return RELIC_TIER.get(round(float(chance or 0), 2), label)
RELIC_CODE = re.compile(r"(?:Lith|Meso|Neo|Axi) [A-Z]\d+")  # the drop tables also hold junk like "Requiem undefined"

# Hotfix 45.0.2 renamed the Caustic mods; warframe.market still lists the old names (checked 2026-12-11).
RENAMED = {"Caustic Induction": "Caustic Trigger", "Caustic Ruinate": "Caustic Ravage",
           "Caustic Fortuity": "Caustic Scope",
           "Caustic Span": "Caustic Reach", "Caustic Bloodlust": "Caustic Furor", "Caustic Severity": "Caustic Edge",
           "Caustic Barillet": "Caustic Ammo Chain"}
# Vendor sources the drop tables don't list (checked on the wiki, 2026-12-09; Tau gear 2026-12-11).
VYATHAN = "Vyathan in Manifold 90-BF (Fornax) sells it for standing; Fornax missions drop it too."
VENDORS = [
    ("Galvanized ", "Arbitration Honors (any Relay): 20 Vitus Essence. Vitus comes from Arbitrations."),
    ("Primed ", "Baro Ki'Teer (every other weekend, Ducats + Credits) or trade for Platinum."),
    ("Archon ", "Chipper in Kahl's Garrison (Drifter's Camp, Earth): Stock from Kahl's weekly missions."),
    ("Brysko", "The Tau quest gives his blueprint. Parts: Fornax bounties (Neuroptics in Lastbloom Lounge, Systems in "
               "Manifold 90-BF, Chassis in Elder Rustgarden) or Takkatamma in Lastbloom Lounge, 20,000 Fornax Alliance "
               "standing each."),
    ("Vondar", VYATHAN), ("Rain & Shine", VYATHAN), ("Dabormu", VYATHAN),
    ("Arcane Transposition", "Fornax bounties, or Helamek (Fornax Alliance) for 5,000 standing; Steel Path Fornax "
                             "bounties drop it too."),
    ("Melee Scourge", "Fornax bounties and the Fornax Alliance vendor."),
    ("Secondary Dauntless", "Fornax bounties and the Fornax Alliance vendor."),
    ("Shotgun Chipflip", "Fornax bounties and the Fornax Alliance vendor."),
    ("Mk1-", "The in-game Market sells it ready-built for 15,000 Credits."),
]
# How to get gear known by its name's start where no shop sells it (wiki, checked 2026-12-12)
GET_BY_NAME = [
    ("Kuva ", "A Kuva Lich carries it: each Lich has one Kuva weapon, yours when you vanquish or convert the Lich."),
    ("Tenet ", "A Sister of Parvos carries it: each Sister has one Tenet weapon, yours when you vanquish or convert "
               "her. Ergo Glast in any Relay also sells Tenet melee weapons and spearguns for 40 Corrupted Holokeys."),
]
# A line of context where the drop tables' source names don't explain themselves (checked on the wiki 2026-12-11).
TIPS = {name.lower(): "The Hokra Brothers drop it: in Tau's Steel Path they hunt you instead of the Acolytes."
        for name in ("Arcane Barricade", "Arcane Investment", "Arcane Thermodynamic", "Magus Phase", "Secondary Targe")}
# How to get gear that never drops from a mission: Clan Dojo research, the in-game Market, Nightwave, vendors
# (db/acquire.json, made by tools/acquire.py from the wiki)
try:
    ACQUIRE = {k.lower(): v for k, v in json.loads(
        (Path(__file__).resolve().parent.parent / "db" / "acquire.json").read_text("utf-8"))["items"].items()}
except (OSError, ValueError, KeyError):
    ACQUIRE = {}


def _clean(s):
    return re.sub(r"\s+", " ", s or "").strip()


def parse_place(place):
    """Split a drop-table place into a dict the UI can show and the coach can route to."""
    place = re.sub(r"(?<=[a-z][^\x00-\x7f])[A-Z]", lambda m: m[0].lower(), _clean(place))  # the data's "StöFler"
    if "Bounty" in place:
        return {"kind": "bounty", "label": place.replace("<b>", "").replace("</b>", "")}
    m = PLACE_RE.match(place)
    if m:
        node = re.sub(r"(?<=\d-)([A-Z][a-z])\b", lambda x: x[1].upper(), m["node"].strip())  # "Manifold 90-Bf" -> 90-BF
        return {"kind": "mission", "planet": m["planet"], "node": node, "type": m["type"] or node,
                "rotation": m["rot"] or "", "label": f'{node} ({m["planet"]})'}
    m = RELIC_RE.match(place)
    if m:
        return {"kind": "relic", "relic": place.split(" Relic")[0], "refine": REFINE.get(m.group(2), m.group(2)),
                "label": place}
    if "Bounty" in place or place.startswith(("Earth/Cetus", "Venus/Orb Vallis", "Deimos/Cambion")):
        return {"kind": "bounty", "label": place.replace("<b>", "").replace("</b>", "")}
    # an enemy: "Hokra-Zef (Level 0 - 100)", "Taro Crewship (Level ...)"
    m = re.fullmatch(r"(.+?) \(Level \d+ - \d+\)", place)
    if m:
        return {"kind": "enemy", "label": m[1]}
    return {"kind": "other", "label": place.replace("<b>", "").replace("</b>", "")}


CURATED = Path(__file__).resolve().parent.parent / "db" / "resources.json"


class GameData:
    def __init__(self):
        try:
            self.curated = {k.lower(): v for k, v in json.loads(CURATED.read_text("utf-8"))["resources"].items()}
        except (OSError, ValueError, KeyError):
            self.curated = {}
        self.lock = threading.RLock()
        self.ready = False
        self.error = None
        self.updated = None
        self.items = {}        # lower name -> item record
        self.drops = {}        # lower item name -> [source dicts]
        self.relics = {}       # "Axi A17" -> {"vaulted": bool, "rewards": [{"item","rarity"}]}
        self.part_relics = {}  # lower prime part -> [relic names]
        self.nodes = {}        # "node|planet" lower -> node record
        self.nodes_by_id = {}  # SolNode123 -> node record
        self.market = {}       # slug -> market record
        self.market_by_name = {}
        self.search_list = []  # (lower, name, kind)
        self.node_drops = {}   # "node|planet" lower -> [{"item", "rotation", "chance"}] (star chart hover)
        self.by_unique = {}    # the game's own path (/Lotus/...) -> lower name, for the loadout in EE.log

    # ---------- loading ----------
    def load(self, force=False):
        try:
            self._load(force)
            self.error = None
        except (OSError, urllib.error.URLError) as e:  # offline: one line in the log, no traceback
            self.error = ("Couldn't download game data (no internet?). Find, Market and item goals fill in "
                          "once it loads; the coach keeps trying.")
            store.log_error(f"game data download failed: {e}")
        except Exception as e:  # keep the coach running on stale or no data
            self.error = f"Couldn't load game data: {e}"
            store.log_error("game data load failed", e)

    def _load(self, force):
        # a day, not three: DE's new drop tables came a day or two after Tau, and 3-day-old copies hid every Tau drop
        age = 0 if force else DAY
        raw = {}
        for cat in MASTERABLE + ["Mods", "Arcanes", "Relics", "Resources", "Node"]:
            raw[cat], _ = net.cached_json(WFCD.format(cat), f"wfcd_{cat}.json", age)
        slim, _ = net.cached_json(DROPS, "drops_slim.json", age)
        sol, _ = net.cached_json(SOLNODES, "solnodes.json", 7 * DAY if not force else 0)
        wfm, _ = net.cached_json(WFM_ITEMS, "wfm_items.json", DAY if not force else 0, {"Language": "en"},
                                 version=lambda: market.collection_version("items"))  # 1.6 MB: only when changed
        built = self._build(raw, slim, sol, wfm)
        with self.lock:
            for k, v in built.items():
                setattr(self, k, v)
            self.updated = time.time()
            self.ready = True

    def _build(self, raw, slim, sol, wfm):
        items, drops, relics, part_relics, nodes, nodes_by_id = {}, {}, {}, {}, {}, {}
        market, market_by_name, by_unique = {}, {}, {}
        normal_mods = {_clean(x.get("name")).lower() for x in raw["Mods"] if x.get("name") and not _variant(x)}

        for x in (wfm.get("data") or []):
            name = ((x.get("i18n") or {}).get("en") or {}).get("name")
            if not name:
                continue
            en = x["i18n"]["en"]
            market[x["slug"]] = {"slug": x["slug"], "name": name, "ducats": x.get("ducats"),
                                 "maxRank": x.get("maxRank"),
                                 "vaulted": x.get("vaulted"), "tags": x.get("tags", []),
                                 "thumb": WFM_IMG + en["thumb"] if en.get("thumb") else None,
                                 "set": x.get("setRoot", False)}
            market_by_name[name.lower()] = x["slug"]
        # the game's new name finds the market's old listing until the market renames it
        for new, old in RENAMED.items():
            slug = market_by_name.get(old.lower())
            if slug and new.lower() not in market_by_name:
                market_by_name[new.lower()] = slug
                market[slug]["aka"] = new

        def add_item(x, kind, **extra):
            name = _clean(x.get("name"))
            if not name or _placeholder(x):
                return
            rec = {"name": name, "kind": kind, "mr": x.get("masteryReq", 0), "prime": bool(x.get("isPrime")),
                   "tradable": bool(x.get("tradable")), "wiki": x.get("wikiaUrl"),
                   "image": IMG + x["imageName"] if x.get("imageName") else None,
                   "masterable": bool(x.get("masterable")), "unique": x.get("uniqueName")}
            rec.update(extra)
            slug = market_by_name.get(name.lower()) or market_by_name.get((name + " Set").lower())
            if slug:
                rec["slug"] = slug
            # Common mods also exist as weaker starter copies with the same name (Serration +40% at rank 3):
            # the normal one wins, and the copies' drop spots aren't the real mod's.
            copy = kind == "Mod" and _variant(x) and name.lower() in normal_mods
            if not copy and kind == "Mod" and items.get(name.lower(), {}).get("copy"):
                items[name.lower()] = rec
            items.setdefault(name.lower(), dict(rec, copy=True) if copy else rec)
            if x.get("uniqueName"):
                by_unique[x["uniqueName"]] = name.lower()
            for d in [] if copy else x.get("drops") or []:
                src = parse_place(d.get("location", ""))
                if src["kind"] == "other":
                    src["kind"] = "enemy" if d.get("type") == name or not d.get("type") else "other"
                src.update(chance=_pct(d.get("chance")), rarity=d.get("rarity"))
                drops.setdefault(name.lower(), []).append(src)

        for cat in MASTERABLE:
            for x in raw[cat]:
                if x.get("masterable"):  # weapon numbers feed the Builds tab's starter builds
                    add_item(x, cat.rstrip("s") if cat not in ("Arch-Gun", "Arch-Melee", "SentinelWeapons") else cat,
                             wtype=x.get("type"), cc=x.get("criticalChance"), cd=x.get("criticalMultiplier"),
                             sc=x.get("procChance"), ms=x.get("multishot"))
        for x in raw["Mods"]:
            add_item(x, "Mod", rarity=x.get("rarity"), modtype=x.get("type"), maxRank=x.get("fusionLimit"),
                     compat=x.get("compatName"), effect=_effect(x))
        for x in raw["Arcanes"]:
            add_item(x, "Arcane", rarity=x.get("rarity"), modtype=x.get("type"),
                     maxRank=max(len(x.get("levelStats") or []) - 1, 0), effect=_effect(x))
        for x in raw["Resources"]:
            add_item(x, "Resource")

        for x in raw["Relics"]:
            name = x.get("name", "")
            if not name.endswith(" Intact"):
                continue
            base = name[:-7]
            rewards = [{"item": _clean(r["item"]["name"]), "rarity": _relic_tier(r.get("chance"), r.get("rarity")),
                        "chance": r.get("chance"),
                        "slug": (r["item"].get("warframeMarket") or {}).get("urlName")}
                       for r in x.get("rewards") or [] if r.get("item")]
            relics[base] = {"name": base, "vaulted": bool(x.get("vaulted")), "rewards": rewards}
            for r in rewards:
                part_relics.setdefault(r["item"].lower(), []).append(base)
            items.setdefault(base.lower(), {"name": base, "kind": "Relic", "tradable": True,
                                            "vaulted": bool(x.get("vaulted")),
                                            "slug": market_by_name.get((base + " Relic").lower())})

        new_relics, dropping = {}, set()  # relics the item data doesn't list yet (it lags DE's updates by days)
        seen = set()
        for x in slim:
            row = (x.get("place"), x.get("item"), x.get("chance"))
            if row in seen:  # DE's tables repeat some rows (171 relic rows in Dec 2026): list each place once
                continue
            seen.add(row)
            item = _clean(x.get("item"))
            src = parse_place(x.get("place", ""))
            if item.endswith(" Relic"):
                dropping.add(item[:-6])
            if src["kind"] == "relic" and src["refine"] != "Intact":
                continue  # one line per relic is enough; refinement odds are shown with the relic
            # tiered by Intact chance
            if src["kind"] == "relic" and src["relic"] not in relics and RELIC_CODE.fullmatch(src["relic"]):
                tier = _relic_tier(x.get("chance"), x.get("rarity"))
                new_relics.setdefault(src["relic"], []).append({"item": item, "rarity": tier, "chance": x.get("chance"),
                                                               "slug": market_by_name.get(item.lower())})
            rarity = _relic_tier(x.get("chance"), x.get("rarity")) if src["kind"] == "relic" else x.get("rarity")
            src.update(chance=_pct(x.get("chance")), rarity=rarity)
            drops.setdefault(item.lower(), []).append(src)
        if dropping:  # the drop tables say what drops today: WFCD's flag lags (it called Tau's 39 new relics vaulted)
            for base, rel in relics.items():
                rel["vaulted"] = base not in dropping
                if items.get(base.lower(), {}).get("kind") == "Relic":
                    items[base.lower()]["vaulted"] = rel["vaulted"]
        for base, rewards in new_relics.items():
            relics[base] = {"name": base, "vaulted": base not in dropping, "rewards": rewards}
            for r in rewards:
                part_relics.setdefault(r["item"].lower(), []).append(base)
            items.setdefault(base.lower(), {"name": base, "kind": "Relic", "tradable": True,
                                            "vaulted": base not in dropping,
                                            "slug": market_by_name.get((base + " Relic").lower())})

        sol_by_id = sol if isinstance(sol, dict) else {}
        for x in raw["Node"]:
            info = sol_by_id.get(x.get("uniqueName"), {})
            rec = {"id": x.get("uniqueName"), "name": x.get("name"), "planet": x.get("systemName"),
                   "type": info.get("type"), "faction": info.get("enemy"),
                   "levels": [x.get("minEnemyLevel"), x.get("maxEnemyLevel")], "mr": x.get("masteryReq", 0)}
            nodes[f'{rec["name"]}|{rec["planet"]}'.lower()] = rec
            nodes_by_id[rec["id"]] = rec
        for sid, info in sol_by_id.items():  # nodes the item data lacks (hubs, new areas)
            if sid not in nodes_by_id and info.get("value"):
                m = re.match(r"^(.*) \((.*)\)$", info["value"])
                name, planet = (m.group(1), m.group(2)) if m else (info["value"], "")
                rec = {"id": sid, "name": name, "planet": planet, "type": info.get("type"),
                       "faction": info.get("enemy"),
                       "levels": [None, None], "mr": 0}
                nodes_by_id[sid] = rec
                nodes.setdefault(f"{name}|{planet}".lower(), rec)

        # Masterable items get their parts (from the drop tables and relics) so "where" can route each part.
        part_names = {k for k in drops} | set(part_relics)
        for low, rec in items.items():
            if rec.get("masterable"):
                parts = sorted({p for p in part_names if p.startswith(low + " ") and _is_part(p[len(low) + 1:])})
                if parts:
                    rec["parts"] = [items.get(p, {}).get("name") or _title(p, rec["name"]) for p in parts]

        search = {}
        for low, rec in items.items():
            search[low] = (low, rec["name"], rec["kind"])
        for low in part_relics:
            search.setdefault(low, (low, _title(low), "Prime part"))
        for low in drops:
            if low not in search and not low[:1].isdigit():
                search[low] = (low, _title(low), "Drop")
        for slug, m in market.items():
            search.setdefault(m["name"].lower(), (m["name"].lower(), m["name"], "Tradable"))
        for low in self.curated:
            search.setdefault(low, (low, _title(low), "Resource"))
        node_drops = {}
        for low, srcs in drops.items():
            for s in srcs:
                if s["kind"] == "mission":
                    node_drops.setdefault(f'{s["node"]}|{s["planet"]}'.lower(), []).append(
                        {"item": items.get(low, {}).get("name") or _title(low), "rotation": s.get("rotation"),
                         "chance": s.get("chance")})
        return {"items": items, "drops": drops, "relics": relics, "part_relics": part_relics, "nodes": nodes,
                "nodes_by_id": nodes_by_id, "market": market, "market_by_name": market_by_name,
                "search_list": sorted(search.values()), "node_drops": node_drops, "by_unique": by_unique}

    # ---------- queries ----------
    def node(self, name, planet=None):
        low = (name or "").lower()
        if planet:
            hit = self.nodes.get(f"{low}|{planet.lower()}")
            if hit:
                return hit
        hit = next((n for k, n in self.nodes.items() if k.split("|")[0] == low), None)
        if hit and planet and not hit.get("planet"):  # e.g. The Index: the node list doesn't name its planet
            hit = dict(hit, planet=planet)
        return hit

    def node_label(self, code):
        """'TauNode155' -> 'Coral (Perita)', from the item data's node list: the world state still sends Tau's nodes
        as codes, and the live node table named TauNode155 wrong (Silica; the drop tables' Defense node is Coral)."""
        rec = self.nodes_by_id.get(code) if self.ready else None
        if not rec or not rec.get("name") or not rec.get("planet"):
            return None
        planet = rec["planet"].title() if rec["planet"].isupper() else rec["planet"]  # "FORNAX"
        return f"{rec['name']} ({planet})"

    def search(self, q, limit=14, kinds=None):
        q = _clean(q).lower()
        if len(q) < 2:
            return []
        starts, words, contains = [], [], []
        for low, name, kind in self.search_list:
            if kinds and kind not in kinds:
                continue
            if low.startswith(q):
                starts.append((len(low), name, kind))
            elif f" {q}" in f" {low}":
                words.append((len(low), name, kind))
            elif q in low:
                contains.append((len(low), name, kind))
        out = [dict(name=n, kind=k)
               for _, n, k in sorted(starts)[:limit] + sorted(words)[:limit] + sorted(contains)[:limit]]
        return out[:limit]

    def info(self, name):
        """Everything the coach knows about one thing: what it is, where to get it, market slug."""
        low = _clean(name).lower()
        rec = dict(self.items.get(low) or {"name": _title(low), "kind": "Resource" if low in self.curated else "Item"})
        slug = rec.get("slug") or self.market_by_name.get(low) or self.market_by_name.get(low + " set")
        if slug:
            rec["slug"] = slug
            m = self.market.get(slug, {})
            rec.setdefault("thumb", m.get("thumb"))
            rec["ducats"] = m.get("ducats")
            if rec["kind"] == "Item":  # gear the item data doesn't know yet: the market's tags say what it is
                tags = m.get("tags", [])  # a rifle mod is tagged "primary" too: mod and arcane come first
                rec["kind"] = ("Mod" if "mod" in tags else "Arcane" if "arcane_enhancement" in tags else
                               next((k for k in ("Warframe", "Primary", "Secondary", "Melee") if k.lower() in tags),
                                    "Item"))
        if not rec.get("parts") and low not in self.items:
            # after an update the drop tables name new gear (Kullervo Prime, Vondar) days before the item data does
            parts = sorted({p for p in [*self.drops, *self.part_relics]
                            if p.startswith(low + " ") and _is_part(p[len(low) + 1:])})
            if parts:
                rec["parts"] = [_title(p, rec["name"]) for p in parts]
        if rec.get("parts"):
            rec["partSources"] = [{"part": p, "sources": self.sources(p)[:4]} for p in rec["parts"]]
        rec["sources"] = self.sources(rec["name"])
        every = [s for p in rec.get("partSources", []) for s in p["sources"]] or rec["sources"]
        if every and all(s["kind"] == "relic" and s.get("vaulted") for s in every):
            rec["advice"] = ("Vaulted: none of its relics drop in missions right now. Buy it on the Market tab, "
                             "open relics you already own, or wait for Varzia's Prime Resurgence.")
        if rec.get("kind") == "Relic" and rec["name"] in self.relics:
            rel = self.relics[rec["name"]]
            rec["rewards"] = rel["rewards"]
            rec["vaulted"] = rel["vaulted"]
        return rec

    def sources(self, name, limit=12):
        """Best places to get an item, best first. Relic sources say if the relic is vaulted."""
        low = _clean(name).lower()
        out = []
        for s in self.drops.get(low, []):
            s = dict(s)
            if s["kind"] == "relic":
                rel = self.relics.get(s["relic"])
                s["vaulted"] = rel["vaulted"] if rel else None
                if not s["vaulted"]:
                    # copies: the cached drop records are shared by every request
                    s["farm"] = [dict(f) for f in self.drops.get((s["relic"] + " relic").lower(), [])
                                 if f["kind"] == "mission"]
                    s["farm"] = sorted(s["farm"], key=lambda f: (not _charted(f["node"], f["planet"]),
                                                                 -(f.get("chance") or 0)))[:3]
                    for f in s["farm"]:
                        f["node_info"] = self.node(f["node"], f["planet"])
            elif s["kind"] == "mission":
                s["node_info"] = self.node(s["node"], s["planet"])
                s["charted"] = _charted(s["node"], s["planet"])
            out.append(s)
        for prefix, text in VENDORS:
            if low.startswith(prefix.lower()):
                out.insert(0, {"kind": "vendor", "label": text, "chance": 100})
        for prefix, text in GET_BY_NAME:
            if low.startswith(prefix.lower()):
                out.insert(0, {"kind": "get", "label": text, "chance": None})
        if low in ACQUIRE:
            out.insert(0, {"kind": "get", "label": ACQUIRE[low], "chance": None})
        if low in TIPS:
            out.insert(0, {"kind": "tip", "label": TIPS[low], "chance": None})
        cur = self.curated.get(low)
        if cur:
            note = " (wiki players' pick)" if not cur.get("verified") else ""
            out = ([{"kind": "farm", "label": spot + note, "chance": None} for spot in cur["spots"]]
                   + ([{"kind": "planet", "label": "Drops on: " + ", ".join(cur["planets"]), "chance": None}]
                      if cur["planets"] else [])
                   + ([{"kind": "tip", "label": cur["note"], "chance": None}] if cur.get("note") else [])
                   + out)
        kind_rank = {"farm": -3, "planet": -2, "tip": -1, "vendor": 0, "get": 0, "mission": 1, "bounty": 2, "relic": 3,
                     "enemy": 4, "other": 5}
        # a place on today's star chart before one that isn't (PvP Conclave, removed nodes), whatever their chances
        out.sort(key=lambda s: (s.get("vaulted") is True, s.get("charted") is False, kind_rank.get(s["kind"], 9),
                                -(s.get("chance") or 0)))
        return _dedupe(out)[:limit]

    def relic_value(self, relic, prices):
        """Expected platinum/ducats of a relic at each refinement, from per-part prices."""
        rel = self.relics.get(relic)
        if not rel:
            return None
        odds = {"Intact": (25.33, 11, 2), "Exceptional": (23.33, 13, 4), "Flawless": (20, 17, 6),
                "Radiant": (16.67, 20, 10)}
        res = {}
        for ref, (c, u, r) in odds.items():
            ev = 0.0
            for rw in rel["rewards"]:
                p = prices.get(rw["slug"] or "", 0) or 0
                ev += p * {"Common": c, "Uncommon": u, "Rare": r}.get(rw["rarity"], 0) / 100
            res[ref] = round(ev, 1)
        return res

    # ---------- loadouts, builds and fissures ----------
    def loadout(self, paths):
        """The log's list of what you brought (see eelog) as [{name, kind, image, mods, arcanes}], Warframe first."""
        out, cur = [], None
        for p in paths or []:
            low = self.by_unique.get(p)
            rec = self.items.get(low) if low and "/Operator/" not in p else None  # the Operator's or Drifter's gear
            if rec and rec["kind"] in ("Mod", "Arcane"):
                if cur is not None and rec["name"] not in cur["mods"] + cur["arcanes"]:
                    cur["arcanes" if rec["kind"] == "Arcane" else "mods"].append(rec["name"])
            elif rec and rec["kind"] in LOADOUT_KINDS:
                cur = {"name": rec["name"], "kind": rec["kind"], "image": rec.get("image"), "mods": [], "arcanes": []}
                out.append(cur)
            elif p.startswith(("/Lotus/Weapons/", "/Lotus/Powersuits/")):
                cur = None  # gear the item data doesn't name (Parazon, amp...): skip what's fitted to it
        return sorted(out, key=lambda x: LOADOUT_KINDS.index(x["kind"]))

    def relic_overview(self, tier, resurgence=()):
        """Which relics of one tier drop right now (and where best), and which are vaulted. `resurgence`: the Prime
        items Varzia sells now; a vaulted relic with their parts is back through Prime Resurgence."""
        tier = tier.strip().title()
        back = tuple(n.lower() + " " for n in resurgence)
        dropping, vaulted = [], []
        for name, rel in self.relics.items():
            if not name.startswith(tier + " "):
                continue
            row = {"name": name, "code": name[len(tier) + 1:], "rewards": [r["item"] for r in rel["rewards"]]}
            farm = sorted((f for f in self.drops.get((name + " relic").lower(), []) if f["kind"] != "relic"),
                          key=lambda f: -(f.get("chance") or 0))
            if farm:
                row["best"] = {k: farm[0].get(k) for k in ("label", "type", "rotation", "chance")}
                row["places"] = len(farm)
                dropping.append(row)
            else:
                row["resurgence"] = bool(back) and any(r.lower().startswith(back) for r in row["rewards"])
                vaulted.append(row)
        key = lambda r: _natural(r["code"])
        return {"tier": tier, "dropping": sorted(dropping, key=key), "vaulted": sorted(vaulted, key=key)}

    def node_relics(self, node_label, limit=8):
        """Relics a node's own mission rewards can give, best chance first. `node_label` looks like 'Mot (Void)'."""
        m = re.match(r"^(.*?) \((.*)\)$", node_label or "")
        if not m:
            return []
        rows = [r for r in self.node_drops.get(f"{m.group(1)}|{m.group(2)}".lower(), [])
                if r["item"].endswith(" Relic")]
        rows.sort(key=lambda r: -(r.get("chance") or 0))
        return [{"relic": r["item"][:-6], "rotation": r.get("rotation"), "chance": r.get("chance")}
                for r in rows[:limit]]

    def cheaper(self, name):
        """A cheaper or easier version of a mod, weapon or Warframe that does the same job, if the game has one."""
        n = _clean(name)
        # its listed swap, then the name without a prefix (Primed Flow: Flow) or a suffix (Soma Prime: Soma)
        tries = ([SWAPS.get(n)]
                 + [n[len(p):] for p in ("Primed ", "Umbral ", "Archon ", "Amalgam ", "Kuva ", "Tenet ", "Prisma ")
                    if n.startswith(p)]
                 + [n[:-len(s)] for s in (" Prime", " Wraith", " Vandal") if n.endswith(s)])
        for t in tries:
            if t and t.lower() != n.lower() and t.lower() in self.items:
                return self.items[t.lower()]["name"]
        return None


LOADOUT_KINDS = ["Warframe", "Primary", "Secondary", "Melee", "Arch-Gun", "Arch-Melee", "Archwing", "Pet", "Sentinel",
                 "SentinelWeapons"]
# Galvanized mods and a few others whose cheaper base mod has a different name (checked on the wiki, 2026-12-09).
SWAPS = {"Galvanized Chamber": "Split Chamber", "Galvanized Aptitude": "Rifle Aptitude",
         "Galvanized Scope": "Argon Scope", "Galvanized Hell": "Hell's Chamber",
         "Galvanized Savvy": "Shotgun Savvy", "Galvanized Diffusion": "Barrel Diffusion",
         "Galvanized Shot": "Sure Shot", "Galvanized Crosshairs": "Hydraulic Crosshairs",
         "Galvanized Steel": "True Steel", "Umbral Fiber": "Steel Fiber",
         "Amalgam Ripkas True Steel": "True Steel"}
ENDO_BASE = {"Common": 10, "Uncommon": 20, "Rare": 30, "Legendary": 40}


def endo_to_max(rec):
    """Endo to take a mod from rank 0 to max: base by rarity x (2^rank - 1) (the wiki's Fusion formula)."""
    base, rank = ENDO_BASE.get(rec.get("rarity")), rec.get("maxRank")
    return base * (2 ** rank - 1) if base and rank else None


def copies_to_max(rec):
    """Copies of an arcane for max rank: 1 + 2 + ... + (rank + 1)."""
    rank = rec.get("maxRank")
    return (rank + 1) * (rank + 2) // 2 if rank else None


def _effect(x):
    """A mod's or arcane's effect at max rank, as one line of plain text."""
    stats = ((x.get("levelStats") or [{}])[-1] or {}).get("stats") or []
    text = " ".join(str(s) for s in stats).replace("\\n", " ").replace("\n", " ")
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", text)).strip() or None


def _placeholder(x):
    """Things DE never named: the data falls back to the internal id squashed into one word ("AshenSetMod" shows
    as "Ashensetmod"), which is no use in a search."""
    tail = (x.get("uniqueName") or "").rsplit("/", 1)[-1]
    return tail != tail.capitalize() and (x.get("name") or "") == tail.capitalize()


def _variant(x):
    """Starter (Beginner/Intermediate) and Expert copies live in their own folders; Primed mods are Expert too."""
    return any(s in (x.get("uniqueName") or "") for s in ("/Beginner/", "/Intermediate/", "/Expert/"))


def _natural(code):
    """Relic codes in reading order: A2 before A10."""
    m = re.match(r"^([A-Za-z]+)(\d+)$", code)
    return (m.group(1), int(m.group(2))) if m else (code, 0)


_PART_LOW = {w.lower() for w in PART_WORDS}


def _is_part(rest):
    rest = rest.lower().replace(" blueprint", "").strip() or "blueprint"
    return rest in _PART_LOW


def _title(low, base=None):
    if base and low.startswith(base.lower()):
        return base + _roman(low[len(base):].title())
    return _roman(" ".join(w if w.isupper() else w.capitalize() for w in low.split()))


def _roman(name):
    """Title case writes Railjack parts as "Mk Iii": numerals stay capitals ("Lavan Glazio Mk III")."""
    return re.sub(r"\b(?:Ii|Iii|Iv|Vi|Vii|Viii|Ix|Xi|Xii)\b", lambda m: m[0].upper(), name)


def _pct(v):
    """Drop chances arrive as percent in both sources (0.22 means 0.22%)."""
    try:
        return round(float(v), 2)
    except (TypeError, ValueError):
        return None


_charted_memo = {}


def _charted(node, planet):
    """False for a mission place today's star chart doesn't have: Conclave modes (Cephalon Capture, Annihilation)
    and nodes removed long ago (Opik, Hapke) are still in the drop tables, and a farm spot there sends the player
    nowhere. True when it's on the map, or the map can't tell (Tau before its quest, a place it doesn't cover)."""
    key = (node, planet)
    if key not in _charted_memo:
        try:
            from . import starchart  # the star chart map and its name matching
            chart = _charted_memo.setdefault("chart", starchart.load_chart())
            pkey, rec = starchart.find(chart, planet or "", node)
            _charted_memo[key] = pkey is None or rec is not None
        except Exception:
            _charted_memo[key] = True
    return _charted_memo[key]


def _dedupe(sources):
    """One line per place. The drop tables list some places twice, as an enemy and as another source ('Derelict
    Vault', 4.17% both times): those read the same, so they count once."""
    seen, out = set(), []
    for s in sources:
        key = ("drop" if s["kind"] in ("enemy", "other") else s["kind"], s.get("label"), s.get("rotation"))
        if key not in seen:
            seen.add(key)
            out.append(s)
    return out
