"""The star chart's map: where every planet, Railjack region, Duviri mode and node is (db/starchart.json, measured in
the game), the names they go by, and the plain directions the HUD shows for F7. Text only: nothing here touches the game.
(The travel macro, which drives the game with this map, lives in travel.py and only in the publisher's own copy.)
"""
import json
import re
import unicodedata
from pathlib import Path

CHART = Path(__file__).resolve().parent.parent / "db" / "starchart.json"
TITLES = {"chart": "{place}", "railjack": "Railjack card (top right) > {place}", "duviri": "Duviri card (top right)"}
PATHS = {"chart": "Esc > Navigation > ", "railjack": "Esc > Navigation > ", "duviri": "Esc > Navigation > ",
         "pom2": "Esc > POM-2 PC (Höllvania)", "tau": "Esc > Tau > Dark Refractory"}
ALIASES = {"VEIL": "VEIL PROXIMA", "TAU SYSTEM": "TAU", "PERITA": "TAU", "FORNAX": "TAU",  # Tau's places
           "ERIS MORTEM": "ERIS", "THE DARK REFRACTORY": "DARK REFRACTORY", "CLAN DOJO": "DOJO"}


def load_chart(path=CHART):
    try:
        return json.loads(Path(path).read_text("utf-8"))
    except (OSError, ValueError):
        return {"planets": {}, "solar": {}, "menu": {}}


def _norm(s):
    """'Stöfler' and 'STOFLER', 'The Index' and 'THE INDEX: ENDURANCE' compare alike."""
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().upper()
    return re.sub(r"[^A-Z0-9]+", " ", s).strip()


def _title(name):
    """KORM'S BELT -> Korm's Belt (str.title() would say Korm'S)."""
    return " ".join(w.capitalize() if "'" in w else w.title() for w in (name or "").split())


def _key_of(chart, planet):
    want = _norm(planet)
    want = ALIASES.get(want, want)
    return next((p for p in (chart.get("planets") or {}) if _norm(p) == want), None)


def find(chart, planet, node=None, node_id=None):
    """(map key, node record) for a target: by the game's id, then by name in the planet's map, then in its Railjack
    region (the game data files Bendar Cluster under Earth), then by a name it starts (The Index -> The Index:
    Endurance). (None, None) when the place isn't mapped, (key, None) when the node isn't."""
    planets = chart.get("planets") or {}
    keys = [k for k in (_key_of(chart, planet), _key_of(chart, f"{planet} Proxima")) if k]
    if node_id:
        for k in keys + [k for k in planets if k not in keys]:  # ids are unique
            hit = next((n for n, r in planets[k].items() if r.get("id") == node_id), None)
            if hit:
                return k, dict(planets[k][hit], name=hit)
    want = _norm(node)
    if want:  # `aka`: other names (the drop tables say "Endless: Tier 3" for The Circuit, "Hell-Scrub: Techrot"...)
        for same in (lambda n, r: want == _norm(n) or any(want == a or want.startswith(a + " ")
                                                          for a in map(_norm, r.get("aka", []))),
                     lambda n, r: _norm(n).startswith(want + " ")):
            for k in keys:
                hit = next((n for n, r in planets[k].items() if same(n, r)), None)
                if hit:
                    return k, dict(planets[k][hit], name=hit)
    return (keys[0] if keys else None), None


def route_of(chart, pkey):
    """How a place is reached: 'chart' (a planet of the star chart), 'railjack' (a Proxima region), or the card or
    pause-menu item it opens from ('duviri', 'pom2', 'tau'). None when it isn't mapped."""
    if pkey in (chart.get("places") or {}):
        return chart["places"][pkey]
    if pkey in (chart.get("proxima") or {}):
        return "railjack"
    return "chart" if pkey in (chart.get("solar") or {}) else None


def directions(chart, planet, node=None, node_id=None):
    """'Esc > Navigation > Railjack card (top right) > Earth Proxima > Bendar Cluster' for the HUD; None if unmapped."""
    pkey, rec = find(chart, planet, node, node_id)
    how = route_of(chart, pkey)
    if not how:
        return None
    text = PATHS[how] + TITLES.get(how, "").format(place=pkey)
    return f"{text} > {_title(rec['name'])}" if rec else text
