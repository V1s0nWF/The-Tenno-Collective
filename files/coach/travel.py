"""The travel macro: opens Navigation (or the pause-menu screen a place lives on), brings up the right planet, Railjack
region or Duviri mode, waits for your click where one is needed, then puts the pointer on the node your next step needs.

Off by default (Settings > Travel macro): it presses keys and moves the mouse in the game, which DE's rules on
automation cover. It runs only on your own key press, only while Warframe is in front and you're in your Orbiter,
and it stops the moment you move the mouse away. The planet click is always yours: in testing, a click the macro
made while the chart was still zooming landed on a mission and started it. The macro itself clicks only things that
never move (the Railjack and Duviri cards, ZOOM OUT, the Steel Path switch), and a mission only if you turn on
"also start it", and only after your planet click proved the chart is where it should be.

How it gets there without reading the screen: db/starchart.json holds where every planet, region and node sits
(fractions of the game window, measured in the game). The Kuva Fortress drifts around the system (one loop every 50
hours), so the macro looks for it with the arrow keys: the game moves the real pointer onto the nearest thing in that
direction, and a spot that isn't any planet's is the fortress. Its node view shifts with it; a few more arrow presses
land on its nodes and show by how much.
"""
import ctypes
import json
import math
import re
import threading
import time
import unicodedata
from ctypes import wintypes as W
from pathlib import Path

from . import store, winapp

CHART = Path(__file__).resolve().parent.parent / "db" / "starchart.json"
user32 = winapp.user32
user32.SetCursorPos.argtypes = [ctypes.c_int, ctypes.c_int]
user32.SendInput.argtypes = [W.UINT, ctypes.c_void_p, ctypes.c_int]
SC = {"esc": (0x01, 0), "enter": (0x1C, 0), "down": (0x50, 1), "up": (0x48, 1), "left": (0x4B, 1), "right": (0x4D, 1)}
EMPTY = (0.08, 0.92)  # a spot with nothing on it (never the quest box at the top)
# Pauses (seconds), measured frame by frame in the user's game on 2026-12-09 (up to 30 screen grabs a second):
#   Esc -> the pause menu takes Enter 0.5-0.6 s later ("menu" is when the Enter presses start, see _open_chart);
#   Enter -> the pointer jumps to the screen centre 0.37 s later (the chart is opening: we wait for that jump);
#   -> the full system fades in, then the chart flies by itself into the last mission's planet, done about 1.5 s
#   after the jump. Wheel events before that are dropped; the first one after it zooms all the way out (one event
#   worth 15 notches is enough), fully out 0.25 s later. So "fly" starts a stream of such events that runs a little
#   past the measured end, then the pointer goes to the planet, and while the macro waits for the player's click it
#   sends one more every 0.1 s for "keep_out" s (until their button goes down) in case the chart was slow: extra
#   events once it's out do nothing.
#   -> after the player's click on a planet its view settles in 0.6-0.7 s (Jupiter, Void, Pluto).
# 2026-12-10: buttons and cards take a click only when it's held ~0.1 s (HOLD); "card" and "screen" are the
# Duviri/Railjack card and the pause-menu screens opening, "item" the pause menu being ready for Enter. A card
# pressed as the chart's fly-in ends (~1.5 s after it opens) was ignored once: "card_ready" waits that out.
# A zoom-out that didn't happen once made a blind click land on a mission: that's why the planet click is always
# the player's.
WAIT = {"menu": 0.3, "fly": 1.2, "stream": 0.6, "settle": 0.1, "keep_out": 3.0, "zoom_in": 1.0,
        "hover": 0.25, "card": 1.6, "zoom_btn": 1.4, "steel_open": 0.5, "steel": 1.2, "item": 0.9, "screen": 1.6,
        "fortress_in": 0.85, "card_ready": 0.8}
HOLD = 0.12          # how long a button press is held
OPEN_TIMEOUT = 1.5   # Enter for this long with no jump of the pointer: the chart didn't open (e.g. at the console)
CLICK_WAIT = 20      # seconds to wait for the player's click on the planet
NEAR = 0.035         # how close to the planet that click must be (fraction of the window width)
FRAME = (1456, 819)  # distances below are pixels of a 16:9 frame this size (the map was measured on one)
FORTRESS_AREA = (0.12, 0.12, 0.82, 0.80)  # where the fortress can be: the cards and buttons are outside it
NEAR_ANCHOR = 14     # an arrow-key landing this close to a planet's own spot is that planet
MATCH = 7            # how close an arrow-key landing must be to where a fortress node should be
PROBES = 14          # arrow-key probes for the fortress before the player is asked to click it
TITLES = {"chart": "{place}", "railjack": "Railjack card (top right) > {place}", "duviri": "Duviri card (top right)"}
PATHS = {"chart": "Esc > Navigation > ", "railjack": "Esc > Navigation > ", "duviri": "Esc > Navigation > ",
         "pom2": "Esc > POM-2 PC (Höllvania)", "tau": "Esc > Tau > Dark Refractory"}
ALIASES = {"VEIL": "VEIL PROXIMA", "TAU SYSTEM": "TAU", "PERITA": "TAU", "FORNAX": "TAU",  # Tau's places
           "ERIS MORTEM": "ERIS", "THE DARK REFRACTORY": "DARK REFRACTORY", "CLAN DOJO": "DOJO"}


class _KI(ctypes.Structure):
    _fields_ = [("wVk", W.WORD), ("wScan", W.WORD), ("dwFlags", W.DWORD), ("time", W.DWORD), ("extra", ctypes.c_size_t)]


class _MI(ctypes.Structure):
    _fields_ = [("dx", W.LONG), ("dy", W.LONG), ("data", W.DWORD), ("flags", W.DWORD), ("time", W.DWORD),
                ("extra", ctypes.c_size_t)]


class _U(ctypes.Union):
    _fields_ = [("ki", _KI), ("mi", _MI)]


class _INPUT(ctypes.Structure):
    _fields_ = [("type", W.DWORD), ("u", _U)]


class Stopped(Exception):
    """The game left the front or the player took the mouse: stop at once."""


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


def _px(a, b):
    return math.hypot((a[0] - b[0]) * FRAME[0], (a[1] - b[1]) * FRAME[1])


def panned(spot, pointer, k, pan):
    """Where a Railjack node measured with the pointer at the screen centre sits for this pointer (its pan factor k)."""
    out = []
    for i, gain in ((0, k), (1, k * pan["ratio_y"])):
        d = min(pointer[i] - pan["centre"][i], pan["reach"][i])  # the pan stops a little right of / below the centre
        out.append(spot[i] - gain * d)
    return out[0], out[1]


def settled(spot, k, pan):
    """Where to put the pointer so a Railjack node ends up under it: a region view pans away from the pointer (see
    starchart.json railjack.pan), so this is the fixed point of pointer = panned(node, pointer), aimed `label` to the
    right of the icon, on the node's name."""
    want = (spot[0] + pan.get("label", 0), spot[1])
    p = want
    for _ in range(40):  # each round shrinks the error by the pan factor (< 1)
        q = panned(want, p, k, pan)
        if abs(q[0] - p[0]) + abs(q[1] - p[1]) < 1e-6:
            break
        p = q
    return p


def fortress_guess(chart, now, seen=()):
    """The sighting of the Kuva Fortress nearest to `now` in its loop: [time, x, y, view shift x, view shift y]."""
    kf = chart.get("kuva_fortress") or {}
    period = (kf.get("period_h") or 50) * 3600
    samples = [s for s in list(kf.get("samples") or []) + list(seen) if len(s) >= 5]
    if not samples:
        return None
    return min(samples, key=lambda s: min((now - s[0]) % period, (s[0] - now) % period))


def fortress_probes(guess, limit=PROBES):
    """Spots to press Down from, the likeliest first. The game picks the nearest thing below within a narrow cone,
    so a spot a little above the fortress lands on it; further out, a grid covers the rest of the system."""
    gx, gy = guess
    near = [(gx + dx, gy + dy) for dx, dy in ((0, -.05), (-.022, -.05), (.022, -.05), (-.045, -.06), (.045, -.06), (0, -.1))]
    grid = [(x / 100, y / 100) for x in range(12, 82, 3) for y in range(8, 74, 7)]
    grid.sort(key=lambda p: _px((p[0], p[1] + .05), (gx, gy)))
    return (near + [p for p in grid if min(_px(p, q) for q in near) > 20])[:limit]


def new_spot(chart, spot):
    """True when an arrow key put the pointer somewhere in the system that is no planet's spot: the fortress."""
    x0, y0, x1, y1 = FORTRESS_AREA
    return (x0 <= spot[0] <= x1 and y0 <= spot[1] <= y1
            and all(_px(spot, a) > NEAR_ANCHOR for a in (chart.get("anchors") or {}).values()))


def match_offset(shape, hits):
    """How far the fortress's node view sits from the stored nodes: the one shift that puts a stored node under every
    spot the arrow keys landed on. None when no shift fits, or more than one does."""
    fits = []
    for sx, sy in shape.values():  # the first landing is one of the nodes: try each
        off = (hits[0][0] - sx, hits[0][1] - sy)
        if all(min(_px(h, (nx + off[0], ny + off[1])) for nx, ny in shape.values()) <= MATCH for h in hits[1:]):
            if all(_px(off, f) > MATCH for f in fits):
                fits.append(off)
    return fits[0] if len(fits) == 1 else None


class Travel:
    def __init__(self, app):
        self.app = app
        self.chart = load_chart()
        self.busy = threading.Lock()
        self.last = None  # {"target", "started", "seconds", "result"}: checked against the log afterwards
        self._at = None

    # ---------- input (only ever into Warframe) ----------
    def _front(self):
        fg = user32.GetForegroundWindow()
        if not winapp.process_name(fg).startswith("warframe"):
            raise Stopped("Warframe isn't in front any more.")
        return fg

    def _key(self, name):
        self._front()
        sc, ext = SC[name]
        flags = 0x0008 | (0x0001 if ext else 0)
        for f in (flags, flags | 0x0002):
            inp = _INPUT(1, _U(ki=_KI(0, sc, f, 0, 0)))
            user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(_INPUT))
            if f == flags:
                time.sleep(0.035)

    def _point(self, fx, fy):
        l, t, w, h = winapp.rect(self._front())
        self._at = (int(l + fx * w), int(t + fy * h))
        user32.SetCursorPos(*self._at)

    def _where(self):
        """The pointer as a fraction of the game window."""
        l, t, w, h = winapp.rect(self._front())
        p = winapp.cursor()
        return ((p[0] - l) / w, (p[1] - t) / h) if p and w and h else None

    def _check_hands_off(self, now=None):
        now = now or winapp.cursor()
        if now and self._at and abs(now[0] - self._at[0]) + abs(now[1] - self._at[1]) > 12:
            raise Stopped("You moved the mouse, so I stopped.")

    def _mouse(self, flags, data=0):
        self._front()
        inp = _INPUT(0, _U(mi=_MI(0, 0, data, flags, 0, 0)))
        user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(_INPUT))

    def _click(self):
        self._mouse(0x0002)
        time.sleep(0.04)
        self._mouse(0x0004)

    def _press(self, fx, fy, speed=1.0):
        """A button or card: the game ignores a quick click on those, so hold it."""
        self._point(fx, fy)
        self._wait("hover", speed)
        self._mouse(0x0002)
        time.sleep(HOLD)
        self._mouse(0x0004)
        self._at = None  # a screen that opens may move the pointer itself

    def _probe(self, key):
        """Press an arrow key; where the game put the pointer once it stopped gliding (window fractions)."""
        before = self._where()
        self._key(key)
        last, t0 = None, time.monotonic()
        while time.monotonic() - t0 < 0.6:
            time.sleep(0.03)
            now = self._where()
            if now == last and (now != before or time.monotonic() - t0 > 0.15):
                break
            last = now
        self._at = winapp.cursor()
        return last

    def _wheel_out(self, seconds):
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            self._front()
            self._check_hands_off()
            self._mouse(0x0800, ctypes.c_uint32(-120 * 15).value)  # one event worth 15 notches (see WAIT)
            time.sleep(0.04)

    def _zoom_out(self, speed, part=1.0):
        self._point(*EMPTY)  # zoom all the way out: the system view is always the same
        self._wheel_out(WAIT["stream"] * speed * part)
        self._wait("settle", speed)

    def _chart_opens(self, seconds):
        """True once the game jumps the pointer to the middle of the screen: the star chart is opening. Any other
        move is the player's, and the next Enter would press whatever the pointer is on: stop."""
        l, t, w, h = winapp.rect(self._front())
        cx, cy = l + w // 2, t + h // 2
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            p = winapp.cursor()
            if p and abs(p[0] - cx) <= 4 and abs(p[1] - cy) <= 4:
                self._at = p
                return True
            self._check_hands_off(p)  # the same reading: a jump between two readings isn't the player
            time.sleep(0.005)
        return False

    def _open_chart(self, nav, skip_esc, speed):
        # The menu takes Enter only once it has finished appearing, 0.5-0.6 s after Esc in testing (a fixed wait
        # was right at that edge), and it highlights Navigation by itself when it appears under the pointer. So point
        # there at once and press Enter every 0.1 s until the chart opens; Enter does nothing in the Orbiter or chart.
        for attempt in range(1 if skip_esc else 2):
            if not skip_esc:
                self._key("esc")                      # pause menu (a second time: the first only left the console)
            self._point(*nav)
            self._wait("menu", speed)
            end = time.monotonic() + OPEN_TIMEOUT
            while time.monotonic() < end:
                self._key("enter")
                if self._chart_opens(0.1):
                    return
            if self._chart_opens(0.4):                # the jump comes 0.37 s after the Enter that worked
                return
        raise Stopped("The star chart didn't open. Press the key again from your Orbiter, away from the console.")

    def _open_item(self, item, skip_esc, speed):
        """A pause-menu screen other than Navigation (POM-2 PC, Tau): one Enter once the menu is surely up."""
        if not skip_esc:
            self._key("esc")
        self._point(*item)
        self._wait("item", speed)
        self._key("enter")
        self._at = None
        self._pause(WAIT["screen"] * speed)

    def _steel(self, on, speed):
        """Set the Steel Path switch without knowing how it's set: it opens with the current mode under the button
        and the other one below (Steel Path) or above (Normal); if that one is already on, the press lands on empty
        space."""
        sp = self.chart["steel_path"]
        self._press(*sp["switch"], speed=speed)
        self._pause(WAIT["steel_open"] * speed)
        self._press(*sp["steel" if on else "normal"], speed=speed)
        self._pause(WAIT["steel"] * speed)

    def _player_clicks(self, spot, wheel=True):
        """Wait for the player's own click near `spot` (anywhere when it's None); returns where it was. Moving well
        away from the spot cancels the trip. Until their button first goes down, keep zooming out every 0.1 s for a
        while (if `wheel`), so a chart that was slow to fly in still ends up showing the whole system."""
        l, t, w, h = winapp.rect(self._front())
        cx, cy = (l + spot[0] * w, t + spot[1] * h) if spot else (0, 0)
        near = NEAR * w
        button = 0x02 if user32.GetSystemMetrics(23) else 0x01  # the physical left button, even if swapped
        was_down = pressed = bool(user32.GetAsyncKeyState(button) & 0x8000)
        begin = time.monotonic()
        end, next_wheel = begin + CLICK_WAIT, begin
        while time.monotonic() < end:
            time.sleep(0.015)
            self._front()
            x, y = winapp.cursor() or (cx, cy)
            far = abs(x - cx) + abs(y - cy) if spot else 0
            if far > 6 * near:
                raise Stopped("You moved away from the planet, so I stopped.")
            down = bool(user32.GetAsyncKeyState(button) & 0x8000)
            if was_down and not down and far <= near:
                return ((x - l) / w, (y - t) / h)
            was_down, pressed = down, pressed or down
            now = time.monotonic()
            if wheel and not pressed and next_wheel <= now < begin + WAIT["keep_out"]:  # never after a press
                self._mouse(0x0800, ctypes.c_uint32(-120 * 15).value)
                next_wheel = now + 0.1
        raise Stopped("No click on the planet, so I stopped.")

    def _wait(self, step, speed=1.0):
        end = time.monotonic() + WAIT[step] * speed
        while time.monotonic() < end:
            time.sleep(0.03)
            self._front()
            self._check_hands_off()

    def _pause(self, seconds):
        """Wait while a screen opens: it may move the pointer itself, so only check the game stays in front."""
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            time.sleep(0.03)
            self._front()

    # ---------- the Kuva Fortress ----------
    def _seen(self):
        return (store.load("fortress.json", {}) or {}).get("seen") or []

    def _find_fortress(self, speed):
        """Its spot in the system view, found with the arrow keys (see the module docstring), and the sighting the
        search started from; (None, sighting) when it wasn't found."""
        guess = fortress_guess(self.chart, time.time(), self._seen())
        if not guess:
            return None, None
        for fx, fy in fortress_probes(guess[1:3]):
            self._point(fx, fy)
            self._pause(0.05 * speed)  # let the game see the pointer there before the key
            hit = self._probe("down")
            if hit and new_spot(self.chart, hit):
                return hit, guess
        return None, guess

    def _fortress_shift(self, shape, speed):
        """In the fortress's own view each arrow press lands on a node: the one shift of the stored nodes that fits
        every landing is how far the view sits from them today. Returns (shift or None, sure): sure takes three
        landings that agree (two can fit a wrong shift by chance, and "also start" clicks only when sure)."""
        self._pause(WAIT["fortress_in"] * speed)  # the zoom-in has to settle first
        hits = []
        for key in ("down", "right", "up", "left", "down", "right"):
            hit = self._probe(key)
            if hit and 0.05 < hit[0] < 0.9 and 0.08 < hit[1] < 0.9 and all(_px(hit, h) > 3 for h in hits):
                hits.append(hit)
                if len(hits) >= 3 and match_offset(shape, hits):
                    return match_offset(shape, hits), True
        return (match_offset(shape, hits) if len(hits) >= 2 else None), False

    def _remember_fortress(self, spot, shift):
        seen = self._seen() + [[int(time.time()), round(spot[0], 4), round(spot[1], 4),
                                round(shift[0], 4), round(shift[1], 4)]]
        store.save("fortress.json", {"seen": seen[-60:]})

    # ---------- the run ----------
    def go(self, planet, node=None, node_id=None, start=False, skip_esc=False, speed=1.0, say=None, steel=None,
           tau_done=False):
        """Take the player to a node, or just to a place when there's no node. `steel` True/False sets the Steel Path
        switch first (None leaves it). Returns {"ok": bool, "text": what to tell the player, ...}. `say(text)` shows a
        prompt on the HUD while the macro waits for the player's click. `tau_done`: the player finished the Tau quest."""
        c = self.chart
        if ALIASES.get(_norm(planet), _norm(planet)) == "TAU":
            return {"ok": False, "text": "The Tau system's star chart opens after the Tau quest; I'll map it once "
                                         "you've played it. Follow the HUD directions for now."}
        pkey, rec = find(c, planet, node, node_id)
        if (node or node_id) and not rec:
            if node and any(_norm(node) == _norm(k) for k in c.get("unreachable") or {}):
                return {"ok": False, "text": f"The {_title(node)} was destroyed: there's nothing there to travel to."}
            return {"ok": False, "text": f"I haven't mapped {node or 'that node'} ({planet}) yet: follow the HUD directions."}
        how = route_of(c, pkey)
        if how == "tau" and tau_done:  # DE's Hotfix 45.0.2: after the quest, Tau opens Tau's own chart
            return {"ok": False, "text": "After the Tau quest, Esc > Tau opens Tau's star chart, and the Dark Refractory is the "
                                         "button at its top right. I haven't mapped that button yet: press it yourself."}
        nav = (c.get("menu") or {}).get("navigation")
        if not how or not nav:
            return {"ok": False, "text": f"I don't know where {planet} is on the star chart yet."}
        if not self.busy.acquire(blocking=False):
            return {"ok": False, "text": "Already on the way."}
        t0, self._at, waited = time.monotonic(), None, 0.0
        name = _title(rec["name"]) if rec else None
        shift, sure = (0.0, 0.0), True
        try:
            self._front()
            if how in ("pom2", "tau"):
                self._open_item(c["menu"][how], skip_esc, speed)
            else:
                self._open_chart(nav, skip_esc, speed)
                self._wait("fly", speed)                  # the chart flies into the last mission's planet by itself
                if how in ("duviri", "railjack"):
                    self._pause(WAIT["card_ready"] * speed)  # the cards ignore a press until the fly-in is over
                if how == "duviri":
                    self._press(*c["duviri"]["card"], speed=speed)
                    self._pause(WAIT["card"] * speed)
                elif how == "railjack":
                    self._press(*c["railjack"]["card"], speed=speed)
                    self._pause(WAIT["card"] * speed)     # it opens on a region: ZOOM OUT shows them all
                    self._press(*c["railjack"]["zoom_out"], speed=speed)
                    self._pause(WAIT["zoom_btn"] * speed)
                else:
                    self._zoom_out(speed)
                    if steel is not None and c.get("steel_path"):
                        self._steel(steel, speed)
                        self._zoom_out(speed, 0.5)        # in case the switch moved the view
            if how in ("chart", "railjack"):
                spot = (c["proxima"] if how == "railjack" else c["solar"])[pkey]
                fortress = pkey == "Kuva Fortress"
                if fortress:
                    spot, guess = self._find_fortress(speed)
                    shift = tuple(guess[3:5]) if guess else shift
                if not rec:                               # just the place: the click is the player's
                    self._point(*(spot or EMPTY))
                    return {"ok": True, "seconds": round(time.monotonic() - t0, 2),
                            "text": f"Here's {pkey}: click it." if spot else f"Click the {pkey} on the chart."}
                if spot:
                    self._point(*spot)                    # the pointer waits on the planet...
                    if say:
                        say(f"When the whole {'Railjack star chart' if how == 'railjack' else 'solar system'} shows, "
                            f"click {pkey} (the pointer is on it). I'll put you on {name}.")
                elif say:
                    say(f"Click the Kuva Fortress yourself: it drifts around the system and I couldn't spot it this "
                        f"time. I'll put you on {name}.")
                t_wait = time.monotonic()
                clicked = self._player_clicks(spot, wheel=how == "chart")  # ...for the player's click (see WAIT)
                waited = time.monotonic() - t_wait
                self._at = None
                if fortress:
                    found, sure = self._fortress_shift({n: tuple(r["pos"]) for n, r in c["planets"][pkey].items()}, speed)
                    shift = found or shift
                    if sure:
                        self._remember_fortress(spot or clicked, found)
            elif not rec:
                return {"ok": True, "seconds": round(time.monotonic() - t0, 2), "text": f"Here's {pkey}."}
            self._at = None
            pos = (rec["pos"][0] + shift[0], rec["pos"][1] + shift[1])
            if how == "railjack" and (c.get("railjack") or {}).get("pan") and rec.get("pan"):
                pos = settled(pos, rec["pan"], c["railjack"]["pan"])  # the view pans with the pointer: aim at its rest
            self._point(*pos)                             # the node lights up as the view settles
            pointed = time.time()
            start = start and how == "chart" and sure and not rec.get("unsure")  # unsure: point, never click
            if start:
                self._wait("zoom_in", speed)              # nodes pass under the pointer mid-zoom: click once settled
                self._click()                             # one click starts it (the game gives a few seconds to cancel)
            secs = round(time.monotonic() - t0 - waited, 2)  # the macro's own time, not the player's
            if rec.get("id"):
                self.last = {"target": rec["id"], "name": name, "planet": pkey, "started": pointed,
                             "seconds": secs, "result": None, "crossed": []}
            if start:
                text = f"Starting {name} ({pkey})."
            elif not sure:
                text = (f"The pointer is where {name} usually sits on the Kuva Fortress, but the fortress has moved: "
                        f"check the name before you click.")
            else:
                text = f"Here's {name} ({pkey}): click it" + (" to start." if how in ("chart", "railjack") else ".")
            return {"ok": True, "seconds": secs, "id": rec.get("id"), "you_clicked_after": round(waited, 2), "text": text}
        except Stopped as e:
            return {"ok": False, "text": str(e)}
        except Exception as e:  # never leave the player stuck mid-menu without a word
            store.log_error("travel macro failed", e)
            return {"ok": False, "text": "The travel macro hit a problem; details are in errors.log."}
        finally:
            self.busy.release()

    def on_hover(self, node_id, at, window=30):
        """The log names each node that comes under the pointer, about 10 s late (`at` is when the coach read the
        line). While the planet zooms in other nodes pass under it first, so the run counts as a hit if the target
        shows up within `window` seconds; the first line after that with no target settles it as a miss."""
        last = self.last
        if not last or last["result"] or at < last["started"] - 1:
            return
        if at > last["started"] + window:
            last["result"] = "the log didn't show it highlighted"
            store.log_error(f"travel macro: aimed at {last['target']}, the log showed {last['crossed']}")
        elif node_id == last["target"]:
            last["result"] = "ok"
        elif len(last["crossed"]) < 8:
            last["crossed"].append(node_id)
