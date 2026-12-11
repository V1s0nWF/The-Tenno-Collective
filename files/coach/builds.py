"""Find builds for any Warframe or weapon: builds from credited guides (db/builds.json), plus a starter build the
coach makes from the item's own crit and status numbers using the usual community setups. A weapon with an Incarnon
form also gets how to get it and finish its evolutions (db/incarnons.json, made by tools/incarnons.py from the wiki).

Overframe, the biggest build site, blocks automated reading, so the coach links to its builds instead, and the player
can import one by pasting its page (`parse_import`).
"""
import datetime as dt
import re
from urllib.parse import quote

from . import gamedata

# The usual community setups, cheapest version of each mod (the Builds tab offers upgrades and swaps).
# Elements are ordered so Cold + Toxin make Viral, with Heat on its own (the "Viral + Heat" setup).
TEMPLATES = {
    "rifle": {
        "crit": ["Serration", "Split Chamber", "Point Strike", "Vital Sense", "Hunter Munitions", "Cryo Rounds",
                 "Infected Clip", "Hellfire"],
        "status": ["Serration", "Split Chamber", "Galvanized Aptitude", "Malignant Force", "Rime Rounds",
                   "Thermite Rounds", "Heavy Caliber", "Vigilante Armaments"],
        "hybrid": ["Serration", "Split Chamber", "Point Strike", "Vital Sense", "Galvanized Aptitude",
                   "Malignant Force",
                   "Rime Rounds", "Thermite Rounds"],
    },
    "shotgun": {
        "crit": ["Point Blank", "Hell's Chamber", "Blunderbuss", "Ravage", "Frigid Blast", "Toxic Barrage",
                 "Scattering Inferno", "Vicious Spread"],
        "status": ["Point Blank", "Hell's Chamber", "Shotgun Savvy", "Frigid Blast", "Toxic Barrage",
                   "Scattering Inferno",
                   "Shell Shock", "Vicious Spread"],
        "hybrid": ["Point Blank", "Hell's Chamber", "Blunderbuss", "Ravage", "Shotgun Savvy", "Frigid Blast",
                   "Toxic Barrage", "Scattering Inferno"],
    },
    "pistol": {
        "crit": ["Hornet Strike", "Barrel Diffusion", "Lethal Torrent", "Pistol Gambit", "Target Cracker", "Frostbite",
                 "Pistol Pestilence", "Heated Charge"],
        "status": ["Hornet Strike", "Barrel Diffusion", "Lethal Torrent", "Sure Shot", "Frostbite", "Pistol Pestilence",
                   "Heated Charge", "Convulsion"],
        "hybrid": ["Hornet Strike", "Barrel Diffusion", "Lethal Torrent", "Pistol Gambit", "Target Cracker",
                   "Sure Shot",
                   "Frostbite", "Pistol Pestilence"],
    },
    "melee": {
        "crit": ["Pressure Point", "Blood Rush", "Organ Shatter", "Berserker Fury", "Reach", "North Wind",
                 "Virulent Scourge", "Molten Impact"],
        "status": ["Pressure Point", "Condition Overload", "Weeping Wounds", "Berserker Fury", "Reach", "North Wind",
                   "Virulent Scourge", "Molten Impact"],
        "hybrid": ["Pressure Point", "Condition Overload", "Blood Rush", "Weeping Wounds", "Organ Shatter",
                   "Berserker Fury", "Reach", "Virulent Scourge"],
    },
}
FRAME_TEMPLATES = [
    ("Balanced", ["Corrosive Projection", "Intensify", "Streamline", "Continuity", "Stretch", "Flow", "Vitality",
                  "Adaptation", "Steel Fiber"],
     "A safe all-round setup for any Warframe: a bit of every ability stat, plus health and damage resistance."),
    ("Ability strength", ["Corrosive Projection", "Intensify", "Transient Fortitude", "Blind Rage", "Streamline",
                          "Flow", "Vitality", "Adaptation", "Continuity"],
     "For Warframes whose abilities deal damage or buff the squad: as much Strength as the other stats allow."),
]
WHY = {
    "crit": "{n} has {cc} crit chance and x{cd} crit damage, so crit mods pay off.",
    "status": "{n} has {sc} status chance{per}, so status and elemental mods pay off.",
    "hybrid": "{n} has both: {cc} crit chance and {sc} status chance{per}.",
}


def family(rec):
    """Which mods a weapon takes: rifle (any primary but shotguns), shotgun, pistol or melee."""
    kind, wtype = rec.get("kind"), rec.get("wtype") or ""
    if kind == "Melee":
        return "melee"
    if kind == "Secondary":
        return "pistol"
    if kind == "Primary":
        return "shotgun" if wtype == "Shotgun" else "rifle"
    return None


def profile(rec):
    """crit, status or hybrid, from the weapon's base numbers. Shotgun status counts across all pellets."""
    cc, sc, ms = rec.get("cc") or 0, rec.get("sc") or 0, rec.get("ms") or 1
    status = 1 - (1 - sc) ** ms if family(rec) == "shotgun" and ms > 1 else sc
    crit, stat = cc >= 0.2, status >= 0.25
    return ("hybrid" if crit and stat else "crit" if crit else "status"), status


def starter_builds(rec):
    """The coach's starter builds for one item (never presented as someone else's build)."""
    if rec.get("kind") == "Warframe":
        return [{"name": name, "by": "Coach starter build", "mods": list(mods), "arcanes": [], "note": why}
                for name, mods, why in FRAME_TEMPLATES]
    fam = family(rec)
    if not fam:
        return []
    prof, status = profile(rec)
    pct = lambda v: f"{round((v or 0) * 100)}%"
    why = WHY[prof].format(n=rec["name"], cc=pct(rec.get("cc")), cd=f'{rec.get("cd") or 1:g}', sc=pct(status),
                           per=" across its pellets" if fam == "shotgun" and (rec.get("ms") or 1) > 1 else "")
    extra = " Add the stance for its weapon type." if fam == "melee" else ""
    out = [{"name": f"{prof.title()} build", "by": "Coach starter build", "mods": list(TEMPLATES[fam][prof]),
            "arcanes": [], "note": why + " Cold and Toxin make Viral; Heat adds damage over time." + extra}]
    other = "status" if prof == "crit" else "crit"
    out.append({"name": f"{other.title()} build", "by": "Coach starter build", "mods": list(TEMPLATES[fam][other]),
                "arcanes": [], "note": f"The other common way to build it, if you'd rather go {other}." + extra})
    return out


def guide_builds(db, name):
    """Builds from credited guides for an item; a Prime's builds also show for the base Warframe and back."""
    low = name.lower()
    base = low[:-6] if low.endswith(" prime") else low
    return [b for b in db.get("builds", []) if b["item"].lower() in (low, base, base + " prime")]


def _circuit_now(circuit, hard, today):
    """This week's place in the Steel Path Circuit rotation (weeks turn Monday 00:00 UTC)."""
    weeks = circuit["weeks"]
    now = (today - dt.date.fromisoformat(circuit["epoch"])).days // 7 % len(weeks)
    if hard:  # the game's own list for this week beats the wiki's schedule
        now = next((i for i, w in enumerate(weeks) if set(w) == set(hard)), now)
    return now


def circuit_next(circuit, hard=None, today=None):
    """Next week's Steel Path Circuit adapters, or None without the rotation."""
    if not circuit:
        return None
    now = _circuit_now(circuit, hard, today or dt.datetime.now(dt.timezone.utc).date())
    return circuit["weeks"][(now + 1) % len(circuit["weeks"])]


def circuit_week(circuit, genesis, hard=None, today=None):
    """When the Steel Path Circuit offers a Genesis adapter: this week, or how many weeks until it's back."""
    weeks, today = circuit["weeks"], today or dt.datetime.now(dt.timezone.utc).date()
    now = _circuit_now(circuit, hard, today)
    target = next(i for i, w in enumerate(weeks) if genesis in w)
    n = 0 if hard and genesis in hard else (target - now) % len(weeks)
    if n == 0:
        return "In this week's Steel Path Circuit: get it now."
    monday = today - dt.timedelta(days=today.weekday()) + dt.timedelta(weeks=n)
    return f"Back in the Steel Path Circuit in {n} week{'s' if n > 1 else ''}, from Monday {monday.day} {monday:%b}."


def incarnon(data, name, hard=None, today=None):
    """How to get a weapon's Incarnon form and finish its evolutions, with where each challenge is quickest."""
    low = name.lower()
    gen = next((g for g, v in data["genesis"].items() if low in (a.lower() for a in v["applies"])), None)
    if gen:
        v = data["genesis"][gen]
        install = {"text": f"Install the {gen} Incarnon Genesis: {v['install']}",
                   "where": "Cavalero in the Chrysalith (Zariman). Find shows where to farm each resource."}
        return {"name": f"{gen} Incarnon Genesis", "get": data["get"]["genesis"],
                "week": circuit_week(data["circuit"], gen, hard, today), "steps": [install] + v["challenges"]}
    nat = next((n for n in data["natural"] if n.lower() == low), None)
    if nat:
        v = data["natural"][nat]
        return {"name": f"{nat} (Incarnon built in)", "get": data["get"][v["from"]], "steps": v["challenges"]}
    return None


def unlisted(game, db, q, kinds=None):
    """New gear with builds here that the item data doesn't list yet (it lags DE's updates by a few days)."""
    q, out = q.strip().lower(), {}
    for b in db.get("builds", []):
        low = b["item"].lower()
        if len(q) >= 2 and q in low and b.get("kind") and low not in game.items and (not kinds or b["kind"] in kinds):
            out.setdefault(low, {"name": b["item"], "kind": b["kind"]})
    return list(out.values())


def find(game, db, name):
    if not game.ready:
        return {"error": "Game data is still loading. Try again in a moment."}
    rec = game.items.get(name.lower())
    new = not rec
    if new:
        rec = next((x for x in unlisted(game, db, name) if x["name"].lower() == name.strip().lower()), None)
        if not rec:
            return {"error": f"The coach doesn't know {name}."}
    return {"item": {k: rec.get(k) for k in ("name", "kind", "image")}, "guide": guide_builds(db, rec["name"]),
            # no weapon numbers for new gear yet, so only a Warframe gets starter builds
            "starter": [] if new and rec["kind"] != "Warframe" else starter_builds(rec),
            "more": "https://duckduckgo.com/?q=" + quote(f'site:overframe.gg/build "{rec["name"]}"')}


# ---------------- importing a build (Overframe page text or a list of names) ----------------

BUILDABLE = ("Warframe", "Primary", "Secondary", "Melee", "Pet", "Sentinel", "SentinelWeapons", "Arch-Gun",
             "Arch-Melee", "Archwing")
OF_LINK = re.compile(r"https?://(?:www\.)?overframe\.gg/build/(?:new/)?(\d+)/([a-z0-9-]+)/?([a-z0-9-]*)/?(?:\?\S*)?",
                     re.I)
OF_END = ("GUIDE", "LOADOUT", "COMMENTS")  # Overframe's sections after the build itself
OF_KINDS = (("WARFRAME", "Warframe"), ("PRIMARY", "Primary"), ("SECONDARY", "Secondary"), ("MELEE", "Melee"),
            ("ARCH-GUN", "Arch-Gun"), ("ARCH-MELEE", "Arch-Melee"), ("ARCHWING", "Archwing"), ("COMPANION", "Pet"))
DRAIN = re.compile(r"[↑↓]?\d{1,2}")  # a mod's capacity drain, the line above its name
NAMEISH = re.compile(r"[A-Z][\w'’&.-]*(?: [\w'’&.-]+){0,5}")


def _slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def _fit(name, n=60):
    """A name cut to n characters at a word, not inside one ('Survival and Looting' never becomes
    'Survival and Lootin')."""
    return name if len(name) <= n else name[:n - 1].rsplit(" ", 1)[0].rstrip(" |,:;-–—") + "…"


def parse_import(game, db, text):
    """A build pasted from Overframe (its page copied with Ctrl+A then Ctrl+C, and/or its link) or any list of mod and
    arcane names, one per line. On Overframe's page each mod is its drain, its name, its effect lines, its slot and its
    rank stars; the arcanes follow the last mod. Names the game data doesn't know yet (it lags new updates) are kept."""
    lines = [ln.strip() for ln in str(text or "")[:200000].splitlines()]
    link = OF_LINK.search(str(text or ""))
    old = {o.lower(): new for new, o in gamedata.RENAMED.items()}  # Overframe may still show a mod's old name

    def known(name):
        name = old.get(name.lower(), name)
        rec = game.items.get(name.lower())
        return (rec["name"], rec.get("kind")) if rec else (name, None)

    item = kind = title = None
    start = 0
    if "ITEM" in lines:  # Overframe's path: ITEM / WEAPON / PRIMARY / SHOTGUN / VONDAR, then the title and author
        i = lines.index("ITEM") + 1
        path = []
        while i < len(lines) and lines[i] and lines[i].isupper():
            path.append(lines[i])
            i += 1
        if path:
            item, start = path[-1], i
            kind = next((k for word, k in OF_KINDS if word in path[:-1]), None)
            title = next((ln for ln in lines[i:i + 3] if ln), None)
    by = next((m.group(1) for ln in lines[start:start + 6] for m in [re.match(r"by (.+?)(?:\s+[—–-]\s+|$)", ln)] if m),
              None)
    end = next((j for j in range(start, len(lines)) if lines[j] in OF_END), len(lines))

    found = {}  # name -> (line, kind): mods and arcanes in page order
    for j in range(start, end):
        ln = lines[j]
        if DRAIN.fullmatch(ln):  # an Overframe mod block: drain, name, effects, slot, stars (before the next block)
            k = next((x for x in range(j + 1, min(j + 4, end)) if lines[x]), None)
            if k is None or lines[k].isupper() or not NAMEISH.fullmatch(lines[k]):
                continue
            block = lines[k + 1:end]
            stop = next((x for x, b in enumerate(block) if DRAIN.fullmatch(b)), len(block))
            if any("★" in b or "☆" in b for b in block[:min(stop, 25)]):
                name, kd = known(lines[k])
                found.setdefault(name, (k, kd or "Mod"))
        elif ln and not ln.isupper():  # any line naming a mod or arcane the game data knows (a pasted list)
            name, kd = known(ln)
            if kd in ("Mod", "Arcane"):
                found.setdefault(name, (j, kd))
    stars = [j for j in range(start, end) if "★" in lines[j] or "☆" in lines[j]]
    if stars:  # Overframe lists the arcanes after the last mod: plain names, known or not
        for j in range(stars[-1] + 1, end):
            if lines[j] and not lines[j].isupper() and NAMEISH.fullmatch(lines[j]):
                name, kd = known(lines[j])
                found.setdefault(name, (j, kd or "Arcane"))
    order = sorted(found.items(), key=lambda x: x[1][0])
    mods = [n for n, (_, kd) in order if kd != "Arcane"][:12]
    arcanes = [n for n, (_, kd) in order if kd == "Arcane"][:4]

    if item:
        rec = game.items.get(item.lower())
        if rec and rec.get("kind") in BUILDABLE:
            item, kind = rec["name"], rec["kind"]
        else:
            rec = next((x for x in unlisted(game, db, item) if x["name"].lower() == item.lower()), None)
            item, kind = (rec["name"], rec["kind"]) if rec else (item.title(), kind)
    elif link:  # only the link: its address names the item
        slug = link.group(2).lower()
        rec = next((r for r in game.items.values() if r.get("kind") in BUILDABLE and _slug(r["name"]) == slug), None)
        rec = rec or next((x for x in unlisted(game, db, slug.replace("-", " "))
                           if _slug(x["name"]) == slug), None)
        item, kind = (rec["name"], rec["kind"]) if rec else (slug.replace("-", " ").title(), None)
    if not title and link and link.group(3):
        title = link.group(3).replace("-", " ").capitalize()
    if not item and not mods and not arcanes:
        return {"error": "No build in that. From Overframe: open the build, press Ctrl+A then Ctrl+C on the page and "
                         "paste it here. A list of mod names, one per line, works too."}
    overframe = bool(link or start)
    return {"item": item, "kind": kind, "name": _fit(title or (f"{item} (imported)" if item else "Imported build")),
            "by": by, "url": link.group(0)[:500] if link else None, "mods": mods, "arcanes": arcanes,
            "from": (f"Overframe, by {by}" if by else "Overframe") if overframe else "a pasted list",
            "unknown": [n for n in mods + arcanes if not game.items.get(n.lower())],
            "linkOnly": bool(link) and not mods and not arcanes}
