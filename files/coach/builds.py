"""Find builds for any Warframe or weapon: builds from credited guides (db/builds.json), plus a starter build the
coach makes from the item's own crit and status numbers using the usual community setups.

Overframe, the biggest build site, blocks automated reading, so the coach links to its builds instead.
"""
from urllib.parse import quote

# The usual community setups, cheapest version of each mod (the Builds tab offers upgrades and swaps).
# Elements are ordered so Cold + Toxin make Viral, with Heat on its own (the "Viral + Heat" setup).
TEMPLATES = {
    "rifle": {
        "crit": ["Serration", "Split Chamber", "Point Strike", "Vital Sense", "Hunter Munitions", "Cryo Rounds",
                 "Infected Clip", "Hellfire"],
        "status": ["Serration", "Split Chamber", "Galvanized Aptitude", "Malignant Force", "Rime Rounds",
                   "Thermite Rounds", "Heavy Caliber", "Vigilante Armaments"],
        "hybrid": ["Serration", "Split Chamber", "Point Strike", "Vital Sense", "Galvanized Aptitude", "Malignant Force",
                   "Rime Rounds", "Thermite Rounds"],
    },
    "shotgun": {
        "crit": ["Point Blank", "Hell's Chamber", "Blunderbuss", "Ravage", "Frigid Blast", "Toxic Barrage",
                 "Scattering Inferno", "Vicious Spread"],
        "status": ["Point Blank", "Hell's Chamber", "Shotgun Savvy", "Frigid Blast", "Toxic Barrage", "Scattering Inferno",
                   "Shell Shock", "Vicious Spread"],
        "hybrid": ["Point Blank", "Hell's Chamber", "Blunderbuss", "Ravage", "Shotgun Savvy", "Frigid Blast",
                   "Toxic Barrage", "Scattering Inferno"],
    },
    "pistol": {
        "crit": ["Hornet Strike", "Barrel Diffusion", "Lethal Torrent", "Pistol Gambit", "Target Cracker", "Frostbite",
                 "Pistol Pestilence", "Heated Charge"],
        "status": ["Hornet Strike", "Barrel Diffusion", "Lethal Torrent", "Sure Shot", "Frostbite", "Pistol Pestilence",
                   "Heated Charge", "Convulsion"],
        "hybrid": ["Hornet Strike", "Barrel Diffusion", "Lethal Torrent", "Pistol Gambit", "Target Cracker", "Sure Shot",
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
    ("Ability strength", ["Corrosive Projection", "Intensify", "Transient Fortitude", "Blind Rage", "Streamline", "Flow",
                          "Vitality", "Adaptation", "Continuity"],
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


def find(game, db, name):
    if not game.ready:
        return {"error": "Game data is still loading. Try again in a moment."}
    rec = game.items.get(name.lower())
    if not rec:
        return {"error": f"The coach doesn't know {name}."}
    return {"item": {k: rec.get(k) for k in ("name", "kind", "image")}, "guide": guide_builds(db, rec["name"]),
            "starter": starter_builds(rec),
            "more": "https://duckduckgo.com/?q=" + quote(f'site:overframe.gg/build "{rec["name"]}"')}
