"""The travel macro: opens Navigation, zooms out, waits on the right planet for your click, then puts the pointer
on the node your next step needs.

Off by default (Settings > Travel macro): it presses keys and moves the mouse in the game, which DE's rules on
automation cover. It runs only on your own key press, only while Warframe is in front and you're in your Orbiter,
and it stops the moment you move the mouse away. The planet click is always yours: in testing, a click the macro
made while the chart was still zooming landed on a mission and started it. It clicks a mission only if you turn on
"also start it", and only after your planet click proved the chart is where it should be.

How it gets there without reading the screen: db/starchart.json holds where every planet and node sits (fractions
of the game window, measured by walking each planet with the arrow keys; the game's log named each node).
"""
import ctypes
import json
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
SC = {"esc": (0x01, 0), "enter": (0x1C, 0)}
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
# A zoom-out that didn't happen once made a blind click land on a mission: that's why the planet click is always
# the player's.
WAIT = {"menu": 0.3, "fly": 1.2, "stream": 0.6, "settle": 0.1, "keep_out": 3.0, "zoom_in": 1.0}
OPEN_TIMEOUT = 1.5   # Enter for this long with no jump of the pointer: the chart didn't open (e.g. at the console)
CLICK_WAIT = 20      # seconds to wait for the player's click on the planet
NEAR = 0.035         # how close to the planet that click must be (fraction of the window width)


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


def find(chart, planet, node=None, node_id=None):
    """(planet key, node record) for a target: by the game's id, then by name, then by a name it starts
    (The Index -> The Index: Endurance); (None, None) when it isn't mapped."""
    planets = chart.get("planets") or {}
    pkey = next((p for p in planets if _norm(p) == _norm(planet)), None)
    if pkey is None:
        return None, None
    nodes = planets[pkey]
    hit = next((n for n, r in nodes.items() if node_id and r.get("id") == node_id), None)
    want = _norm(node)
    hit = hit or next((n for n in nodes if want and _norm(n) == want), None)
    hit = hit or next((n for n in nodes if want and _norm(n).startswith(want + " ")), None)
    return pkey, (dict(nodes[hit], name=hit) if hit else None)


class Travel:
    def __init__(self, app):
        self.app = app
        self.chart = load_chart()
        self.busy = threading.Lock()
        self.last = None  # {"target", "started", "seconds", "result"}: checked against the log afterwards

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

    def _wheel_out(self, seconds):
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            self._front()
            self._check_hands_off()
            self._mouse(0x0800, ctypes.c_uint32(-120 * 15).value)  # one event worth 15 notches (see WAIT)
            time.sleep(0.04)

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

    def _player_clicks(self, fx, fy):
        """Wait for the player's own click near (fx, fy). Moving well away from it cancels the trip. Until their
        button first goes down, keep zooming out every 0.1 s for a while, so a chart that was slow to fly in (the
        first one after starting the game, a busy PC) still ends up showing the whole system."""
        l, t, w, h = winapp.rect(self._front())
        cx, cy, near = l + fx * w, t + fy * h, NEAR * w
        button = 0x02 if user32.GetSystemMetrics(23) else 0x01  # the physical left button, even if swapped
        was_down = pressed = bool(user32.GetAsyncKeyState(button) & 0x8000)
        begin = time.monotonic()
        end, wheel = begin + CLICK_WAIT, begin
        while time.monotonic() < end:
            time.sleep(0.015)
            self._front()
            x, y = winapp.cursor() or (cx, cy)
            far = abs(x - cx) + abs(y - cy)
            if far > 6 * near:
                raise Stopped("You moved away from the planet, so I stopped.")
            down = bool(user32.GetAsyncKeyState(button) & 0x8000)
            if was_down and not down and far <= near:
                return True
            was_down, pressed = down, pressed or down
            now = time.monotonic()
            if not pressed and wheel <= now < begin + WAIT["keep_out"]:  # button read just now: never after a press
                self._mouse(0x0800, ctypes.c_uint32(-120 * 15).value)
                wheel = now + 0.1
        raise Stopped("No click on the planet, so I stopped.")

    def _wait(self, step, speed=1.0):
        end = time.monotonic() + WAIT[step] * speed
        while time.monotonic() < end:
            time.sleep(0.03)
            self._front()
            self._check_hands_off()

    # ---------- the run ----------
    def go(self, planet, node=None, node_id=None, start=False, skip_esc=False, speed=1.0, say=None):
        """Take the player to a node. Returns {"ok": bool, "text": what to tell the player, ...}.
        `say(text)` shows a prompt on the HUD while the macro waits for the player's click on the planet."""
        pkey, rec = find(self.chart, planet, node, node_id)
        if not rec:
            return {"ok": False, "text": f"I haven't mapped {node or 'that node'} ({planet}) yet: follow the HUD directions."}
        solar = (self.chart.get("solar") or {}).get(pkey)
        nav = (self.chart.get("menu") or {}).get("navigation")
        if not (solar and nav):
            return {"ok": False, "text": f"I don't know where {pkey} is on the star chart yet."}
        if not self.busy.acquire(blocking=False):
            return {"ok": False, "text": "Already on the way."}
        t0, self._at = time.monotonic(), None
        try:
            self._front()
            self._open_chart(nav, skip_esc, speed)
            self._wait("fly", speed)                  # the chart flies into the last mission's planet by itself
            self._point(*EMPTY)                       # zoom all the way out: the system view is always the same
            self._wheel_out(WAIT["stream"] * speed)
            self._wait("settle", speed)
            self._point(*solar)                       # the pointer waits on the planet...
            t_planet = time.monotonic()
            if say:
                say(f"When the whole solar system shows, click {pkey} (the pointer is on it). I'll put you on {rec['name'].title()}.")
            self._player_clicks(*solar)               # ...for the player's click (never a blind one: see WAIT)
            t_click = time.monotonic()
            self._at = None
            self._point(*rec["pos"])                  # at once: the node lights up as the zoom-in brings it there
            pointed = time.time()
            start = start and not rec.get("unsure")   # a node measured two different ways: point, never click
            if start:
                self._wait("zoom_in", speed)          # nodes pass under the pointer mid-zoom: click only once settled
                self._click()                         # one click starts it (the game gives a few seconds to cancel)
            secs = round(time.monotonic() - t0 - (t_click - t_planet), 2)  # the macro's own time, not the player's
            self.last = {"target": rec["id"], "name": rec["name"].title(), "planet": pkey, "started": pointed,
                         "seconds": secs, "result": None, "crossed": []}
            verb = "Starting" if start else "Here's"
            return {"ok": True, "seconds": secs, "id": rec["id"], "to_planet": round(t_planet - t0, 2),
                    "you_clicked_after": round(t_click - t_planet, 2),
                    "text": f"{verb} {rec['name'].title()} ({pkey})" + ("." if start else ": click it to start.")}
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
