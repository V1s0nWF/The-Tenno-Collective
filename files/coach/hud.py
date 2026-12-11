"""The in-game HUD: a small click-through overlay over Warframe (Borderless Fullscreen).

Tkinter + user32, the same technique as the PoE2 coach: it never takes focus, clicks go through to the
game, and it turns see-through while the mouse is over it. It shows only while Warframe or the coach
is in front. Everything runs on one Tk thread; other threads talk to it through a queue.
"""
import json
import queue
import re
import threading
import time
import tkinter as tk
import tkinter.font as tkfont

from . import APP_NAME, store, winapp

THEMES = {"lotus": ("#4fd1c5", "#e6c27a"), "tau": ("#a78bfa", "#f0abfc"), "orokin": ("#e3b95b", "#f4ecd8"),
          "corpus": ("#43b8ff", "#b6f0ff"), "grineer": ("#f06b47", "#d9c27a"), "infested": ("#8be35a", "#d0a6ff"),
          "hex": ("#ff5fd2", "#5ff2ff"), "daylight": ("#0f8f86", "#b0761c")}
BG, FG, DIM, LINE = "#0b0f15", "#e8edf3", "#8a96a6", "#1f2833"
FADE_IN, FADE_OUT = 0.18, 0.4  # seconds: appear quickly, fade away gently
FADE_SPEED = {"fast": 0.5, "normal": 1.0, "slow": 2.0}  # the player's "Fade speed" setting
FONTS = {"f_small": ("Bahnschrift", 11, "bold"), "f_title": ("Bahnschrift", 17, "bold"),
         "f_text": ("Segoe UI", 13, "normal"), "f_row": ("Segoe UI", 12, "normal")}


def _short(text, n):
    """Cut a long line at a word, with an ellipsis, so the HUD never ends mid-word."""
    text = str(text)
    return text if len(text) <= n else text[:n].rsplit(" ", 1)[0].rstrip(",;:") + "…"


def _brief(text, n):
    """The HUD is read at a glance (the coach window keeps the full text): long asides in brackets go, and a line
    that's still too long ends after a whole sentence, else at a comma or colon, else at a word."""
    text = re.sub(r"\s*\([^()]{25,}\)", "", str(text)).strip()
    if len(text) <= n:
        return text
    head = text[:n + 1]
    end = max(head.rfind(m) for m in (". ", "! ", "? "))
    if end >= 40:
        return head[:end + 1]
    end = max(head.rfind(m) for m in (", ", "; ", ": "))
    if end >= 40:
        return head[:end].rstrip() + "…"
    return _short(text, n)


def _dur(sec):
    if sec <= 0:
        return "now"
    d, h, m = int(sec // 86400), int(sec % 86400 // 3600), int(sec % 3600 // 60)
    return f"{d}d {h}h" if d else f"{h}h {m:02d}m" if h else f"{m}m {int(sec % 60):02d}s"


def _secs(iso):
    import datetime as dt
    try:
        return (dt.datetime.fromisoformat(iso.replace("Z", "+00:00"))
                - dt.datetime.now(dt.timezone.utc)).total_seconds()
    except (AttributeError, ValueError):
        return None


class Hud:
    def __init__(self, app):
        self.app = app
        self.q = queue.Queue()
        self.state = None
        self.panels = {}       # name -> (until, title, rows)
        self.hidden = False    # F8
        self.moving = False
        self.alpha = 0.0
        self.target = 0.0
        self._fade = None      # (start time, from alpha, to alpha, seconds) of the running fade
        self._size = 1.0       # the "HUD size" setting the fonts were built for
        self._fading = False
        self._model = None

    # ---------- called from other threads ----------
    def toggle(self):
        self.q.put(("toggle",))

    def show(self):
        self.q.put(("show",))

    def move_mode(self, on=True):
        self.q.put(("move", on))

    def start(self):
        threading.Thread(target=self._run, name="hud", daemon=True).start()

    # ---------- the Tk thread ----------
    def _run(self):
        try:
            self.sub = self.app.subscribe()
            self.root = tk.Tk()
            self.root.withdraw()
            self.root.title(winapp.HUD_TITLE)  # what capture tools like OBS list it as (Tk calls it "tk")
            self.root.overrideredirect(True)
            self.root.attributes("-topmost", True)
            self.root.attributes("-alpha", 0.0)
            self.root.configure(bg=BG)
            self.root.geometry("+-4000+-4000")
            self._apply_size(float((self.app.settings.get("hud") or {}).get("size", 1.0)))
            self.c = tk.Canvas(self.root, width=self.width, height=100, bg=BG, highlightthickness=0, bd=0)
            self.c.pack()
            self.c.bind("<ButtonPress-1>", self._drag_start)
            self.c.bind("<B1-Motion>", self._drag)
            self.c.bind("<ButtonRelease-1>", self._drag_end)
            self.c.bind("<Button-3>", lambda e: self.move_mode(False))
            self.root.update_idletasks()
            self.win = winapp.Win32()
            # No-focus and click-through before the window is ever shown, so starting it never takes focus from the
            # game.
            self.win.click_through(self.root.winfo_id(), True)
            self.root.deiconify()
            self.root.update_idletasks()
            self.win.click_through(self.root.winfo_id(), True)
            self._place()
            self._tick()
            self.root.mainloop()
        except Exception as e:  # the coach keeps running without a HUD
            store.log_error("HUD failed", e)

    def _apply_size(self, size):
        """Screen height x the player's HUD size: width and fonts follow (fonts are reconfigured in place)."""
        self._size = size
        self.k = max(0.8, self.root.winfo_screenheight() / 1440) * size
        self.width = int(360 * self.k)
        for name, (family, px, weight) in FONTS.items():
            if getattr(self, name, None) is not None:
                getattr(self, name).configure(size=-int(px * self.k))
            else:
                setattr(self, name, tkfont.Font(family=family, size=-int(px * self.k), weight=weight))
        if getattr(self, "c", None) is not None:
            self.c.configure(width=self.width)

    def _place(self):
        pos = (self.app.settings.get("hud") or {}).get("pos")
        sw = self.root.winfo_screenwidth()
        default = [sw - self.width - int(28 * self.k), int(120 * self.k)]
        x0, y0, vw, vh = winapp.virtual_screen()
        try:
            x, y = int(pos[0]), int(pos[1])
            ok = x0 <= x <= x0 + vw - 60 and y0 <= y <= y0 + vh - 60
        except (TypeError, ValueError, IndexError):
            ok = False
        if not ok:  # never saved, or saved on a monitor that is gone now
            x, y = default
        self.win.move(self.root.winfo_id(), x, y)

    def _tick(self):
        try:
            self._drain()
            self._visibility()
            if self.alpha or self.target or self.moving:  # nothing to draw while it's hidden
                self._draw()
        except Exception as e:
            store.log_error("HUD tick failed", e)
        finally:
            if not self.app._stop.is_set():
                idle = not (self.alpha or self.target or self.moving)  # hidden: look 4 times a second, not 10
                self.root.after(250 if idle else 100, self._tick)
            else:
                self.app.unsubscribe(self.sub)
                self.root.destroy()

    def _drain(self):
        while True:
            try:
                cmd = self.q.get_nowait()
            except queue.Empty:
                break
            if cmd[0] == "toggle":
                self.hidden = not self.hidden
            elif cmd[0] == "show":
                self.hidden = False
            elif cmd[0] == "move":
                self.moving = cmd[1]
                if self.moving:
                    self.win.catch_clicks(self.root.winfo_id())
                    self.hidden = False
                else:
                    self.win.click_through(self.root.winfo_id(), True)
                    x, y = self.root.winfo_rootx(), self.root.winfo_rooty()
                    self.app.set_settings({"hud": {"pos": [x, y]}})
                self._model = None
        while True:
            try:
                kind, data = self.sub.get_nowait()
            except queue.Empty:
                break
            if kind == "state":
                self.state = json.loads(data)
            elif kind == "rewards":
                r = json.loads(data)
                rows = [(x["item"], f'{x["platinum"]}p' if x.get("platinum") is not None else "–",
                         f'{x["ducats"]}d' if x.get("ducats") else "") for x in r.get("rewards", [])[:6]]
                title = f'{r["relic"]}: best picks' if rows else "Relic rewards"
                self.panels["rewards"] = (time.time() + 30, title,
                                          rows or [("Pick your relic in Market > Relic helper", "", "")])
                self.hidden = False
            elif kind == "toast":
                t = json.loads(data)
                self.panels["alert"] = (time.time() + (25 if t.get("sticky") else 12), "Coach",
                                        [(t.get("hud") or t.get("text", ""), "", "")])
            elif kind == "deal":  # a price alert hit: it stays up 2 minutes, or until the whisper is copied
                d = json.loads(data)
                if d.get("copied"):
                    self.panels["deal"] = (time.time() + 12, "Whisper copied",
                                           [("Open chat, paste it (Ctrl+V) and send.", "", "")])
                else:
                    self.panels["deal"] = (time.time() + 120, f'Price alert: {d.get("name", "")}', [
                        (f'{d.get("price")}p from {d.get("seller")} (your alert: {d.get("target")}p)', "", ""),
                        (f'Press {d.get("key", "F10")} to copy their whisper', "", "")])
                self.hidden = False
                self.panels.pop("alert", None)  # the same news: show it once
            elif kind == "route":
                r = json.loads(data)
                self.panels["route"] = (time.time() + 30, "Where to go: " + r.get("title", ""),
                                        [(x, "", "") for x in r.get("lines", [])])
                self.hidden = False
            elif kind == "hover":
                n = json.loads(data)
                if n.get("name"):
                    lv = n.get("levels") or [None, None]
                    sub = " · ".join(x for x in (n.get("type"), n.get("faction"),
                                                 f"lv {lv[0]}-{lv[1]}" if lv[0] else "") if x)
                    rows = [(sub, "", "")] + [(r["item"], f'{r["rotation"] or ""} {r["chance"]}%'.strip(), "")
                                              for r in n.get("rewards", []) if "credits" not in r["item"].lower()][:4]
                    self.panels["hover"] = (time.time() + 9, f'{n["name"]} ({n.get("planet", "")})', rows)

    def _visibility(self):
        st = self.state or {}
        hud = (st.get("settings") or {}).get("hud") or {}
        fg = self.win.foreground()
        game = winapp.process_name(fg).startswith("warframe") if fg else False
        ours = fg and winapp.window_text(fg) in (winapp.MAIN_TITLE, winapp.HUD_TITLE)
        want = hud.get("enabled", True) and not self.hidden and (game or ours or self.moving)
        opacity = float(hud.get("opacity", 0.94))
        cur = self.win.cursor()
        if want and cur and not self.moving and hud.get("peek", True):
            x, y = self.root.winfo_rootx(), self.root.winfo_rooty()
            if x <= cur[0] <= x + self.root.winfo_width() and y <= cur[1] <= y + self.root.winfo_height():
                opacity = 0.15  # see through it while the mouse is over it
        self.target = opacity if want else 0.0
        self._fade_to(self.target)
        if hud.get("top", True) != bool(self.root.attributes("-topmost")):
            self.root.attributes("-topmost", hud.get("top", True))

    def _fade_to(self, target):
        goal = self._fade[2] if self._fading else self.alpha  # where it's heading, or where it is
        if abs(goal - target) > 0.005:
            hud = ((self.state or {}).get("settings") or {}).get("hud") or {}
            secs = (FADE_IN if target > self.alpha else FADE_OUT) * FADE_SPEED.get(hud.get("fade"), 1.0)
            self._fade = (time.perf_counter(), self.alpha, target, secs)  # a new goal: glide there from where it is now
            if not self._fading:
                self._fading = True
                self._fade_step()

    def _fade_step(self):
        """One frame of a fade, about 60 a second and timed by the clock, so showing and hiding glide."""
        t0, a0, a1, secs = self._fade
        p = min(1.0, (time.perf_counter() - t0) / secs)
        self.alpha = a1 if p >= 1 else a0 + (a1 - a0) * p * p * (3 - 2 * p)  # smoothstep: gentle start and end
        try:
            self.root.attributes("-alpha", round(self.alpha, 3))
        except tk.TclError:  # the window closed mid-fade
            self._fading = False
            return
        if p < 1:
            self.root.after(15, self._fade_step)
        else:
            self._fading = False

    def _model_of(self):
        st = self.state
        if not st:
            return None
        hud = st["settings"].get("hud") or {}
        cards = [c for c in st.get("next", []) if c.get("kind") != "info"] or st.get("next", [])
        c = cards[0] if cards else None
        daily = [t for t in st.get("tasks", []) if t["period"] in ("daily", "sortie") and not t["locked"]]
        w = st.get("world") or {}
        timers = [("Daily", next((t["resets"] for t in st["tasks"] if t["period"] == "daily"), None)),
                  ("Weekly", next((t["resets"] for t in st["tasks"] if t["period"] == "weekly"), None)),
                  ("Sortie", (w.get("sortie") or {}).get("expiry"))]
        if (w.get("baro") or {}).get("active"):
            timers.append(("Baro leaves", w["baro"]["expiry"]))  # he is here: the time is until he goes
        now = time.time()
        panels = [(k, p[1], tuple(p[2])) for k, p in sorted(self.panels.items()) if p[0] > now]
        hk = st["settings"].get("hotkeys") or {}
        keys = tuple(f"{hk.get(a, d)} {label}" for a, d, label in
                     (("route", "F7", "where to go"), ("hud", "F8", "hide HUD"), ("panel", "F9", "coach")))
        return {
            "keys": keys if hud.get("keys", True) else (),
            "theme": st["settings"].get("theme", "lotus"), "accent": st["settings"].get("accent"),
            "place": (st.get("log") or {}).get("place") if hud.get("location", True) else None,
            "title": c["title"] if c and hud.get("next", True) else None,
            "step": (next((s for s in (c or {}).get("steps") or [] if s), (c or {}).get("why"))
                     if c and hud.get("next", True) else None),
            "tip": (c or {}).get("why") if c and hud.get("next", True) and hud.get("tips", True) else None,
            "done": sum(t["done"] for t in daily), "total": len(daily), "check": hud.get("checklist", True),
            "timers": tuple(t for t in timers if t[1]) if hud.get("timers", True) else (), "panels": tuple(panels),
            "moving": self.moving, "size": float(hud.get("size", 1.0)),
        }

    def _draw(self):
        m = self._model_of()
        if m is None:
            return
        if m["size"] != self._size:  # the HUD size setting changed: new fonts and width, then a full redraw
            self._apply_size(m["size"])
        key = json.dumps({k: v for k, v in m.items() if k != "timers"} | {"tn": [t[0] for t in m["timers"]]},
                         default=str)
        if key != self._model:
            self._model = key
            self._layout(m)
        for item, iso in getattr(self, "_timer_items", []):
            s = _secs(iso)
            if s is not None:
                self.c.itemconfigure(item, text=_dur(s))

    def _layout(self, m):
        c, k, w = self.c, self.k, self.width
        accent, accent2 = THEMES.get(m["theme"], THEMES["lotus"])
        accent = m["accent"] or accent
        c.delete("all")
        pad, y = int(14 * k), int(12 * k)
        inner = w - 2 * pad
        # header: logo hex + location
        hx = pad + int(7 * k)
        r = 7 * k
        c.create_polygon(hx, y, hx + r, y + r * .5, hx + r, y + r * 1.5, hx, y + 2 * r, hx - r, y + r * 1.5, hx - r,
                         y + r * .5,
                         outline=accent, fill="", width=max(1, int(1.6 * k)))
        c.create_text(pad + int(22 * k), y + r, anchor="w", text=(m["place"] or APP_NAME).upper(), fill=DIM,
                      font=self.f_small)
        if m["moving"]:
            c.create_text(w - pad, y + r, anchor="e", text="DRAG · RIGHT-CLICK TO FINISH", fill=accent,
                          font=self.f_small)
        y += int(26 * k)
        for key, title, rows in m["panels"]:
            top = y
            c.create_text(pad + int(10 * k), y + int(8 * k), anchor="nw", text=title, fill=FG, font=self.f_small,
                          width=inner - int(20 * k))
            y += int(28 * k)
            for left, right, extra in rows:
                t = c.create_text(pad + int(10 * k), y, anchor="nw", text=left,
                                  fill=FG if right or key in ("route", "alert", "deal") else DIM,
                                  font=self.f_row, width=inner - int((110 if right else 20) * k))
                if right:
                    c.create_text(w - pad - int(10 * k), y, anchor="ne", text=f"{right}  {extra}".strip(), fill=accent2,
                                  font=self.f_row)
                y = max(y + int(19 * k), c.bbox(t)[3] + int(3 * k))
            y += int(6 * k)
            c.create_rectangle(pad, top, w - pad, y, outline=accent, width=1)
            c.tag_lower(c.create_rectangle(pad + 1, top + 1, w - pad - 1, y - 1, outline="", fill="#101722"))
            y += int(10 * k)
        if m["title"]:
            t = c.create_text(pad, y, anchor="nw", text=m["title"], fill=FG, font=self.f_title, width=inner)
            y = c.bbox(t)[3] + int(4 * k)
            if m["step"]:
                t = c.create_text(pad, y, anchor="nw", text=_brief(m["step"], 90), fill=DIM, font=self.f_text,
                                  width=inner)
                y = c.bbox(t)[3] + int(6 * k)
            if m["tip"] and m["tip"] != m["step"]:
                t = c.create_text(pad, y, anchor="nw", text="Why: " + _brief(m["tip"], 70), fill=accent2,
                                  font=self.f_row, width=inner)
                y = c.bbox(t)[3] + int(10 * k)
        if m["check"] and m["total"]:
            c.create_text(pad, y + int(4 * k), anchor="w", text="Today", fill=DIM, font=self.f_row)
            bx0, bx1 = pad + int(52 * k), w - pad - int(40 * k)
            c.create_rectangle(bx0, y, bx1, y + int(7 * k), outline="", fill=LINE)
            frac = m["done"] / m["total"]
            if frac:
                c.create_rectangle(bx0, y, bx0 + (bx1 - bx0) * frac, y + int(7 * k), outline="", fill=accent)
            c.create_text(w - pad, y + int(4 * k), anchor="e", text=f'{m["done"]}/{m["total"]}', fill=DIM,
                          font=self.f_row)
            y += int(20 * k)
        self._timer_items = []
        x = pad
        for label, iso in m["timers"]:
            lt = c.create_text(x, y, anchor="nw", text=label, fill=DIM, font=self.f_row)
            x = c.bbox(lt)[2] + int(5 * k)
            vt = c.create_text(x, y, anchor="nw", text="", fill=FG, font=self.f_row)
            self._timer_items.append((vt, iso))
            x += int(62 * k)
            if x > w - int(90 * k):
                x, y = pad, y + int(20 * k)
        y += int(26 * k) if m["timers"] else int(6 * k)
        if m["keys"]:  # the hotkey reminder
            t = c.create_text(pad, y - int(2 * k), anchor="nw", text="   ".join(m["keys"]), fill=DIM, font=self.f_row,
                              width=inner)
            y = c.bbox(t)[3] + int(10 * k)
        h = int(y)
        c.create_rectangle(0, 0, w - 1, h - 1, outline=accent, width=1)
        c.tag_lower(c.create_rectangle(1, 1, w - 2, h - 2, outline="", fill=BG))
        c.configure(height=h)
        self.root.geometry(f"{w}x{h}")

    # ---------- dragging (only in move mode) ----------
    def _drag_start(self, e):
        self._from = (e.x_root - self.root.winfo_rootx(), e.y_root - self.root.winfo_rooty()) if self.moving else None

    def _drag(self, e):
        if self.moving and self._from:
            self.win.move(self.root.winfo_id(), e.x_root - self._from[0], e.y_root - self._from[1])

    def _drag_end(self, e):
        self._from = None
