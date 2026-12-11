"""Local web server for the coach's window: static files, a JSON API and live updates (server-sent events).

Listens on 127.0.0.1 only. Requests must name our own host (blocks DNS rebinding) and changes must carry
an X-Coach header (a web page in your browser can't add it without our permission, which blocks CSRF).
"""
import json
import mimetypes
import queue
import re
import threading
import urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from . import builds, market, net, store
from .app import MACRO


def engine_mr(app):
    st = app.player.get("mr")
    return st if st is not None else app.achievements.detected_mr()

WEB = Path(__file__).resolve().parent.parent / "web"
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/css", ".css")


def make_handler(app, port):
    allowed_hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        server_version = "WarframeCoach"

        def log_message(self, fmt, *args):  # keep the console quiet
            pass

        # ---------- helpers ----------
        def _send(self, code, body, ctype="application/json; charset=utf-8", extra=None):
            data = (body if isinstance(body, bytes)
                    else json.dumps(body, ensure_ascii=False, default=str).encode("utf-8"))
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(data)

        def _host_ok(self):
            return self.headers.get("Host", "") in allowed_hosts

        def _body(self):
            n = int(self.headers.get("Content-Length") or 0)
            if n > 1_000_000:
                raise ValueError("too large")
            body = json.loads(self.rfile.read(n) or b"{}")
            if not isinstance(body, dict):
                raise ValueError("expected a JSON object")
            return body

        # ---------- GET ----------
        def do_GET(self):
            if not self._host_ok():
                return self._send(403, {"error": "forbidden"})
            url = urlparse(self.path)
            q = {k: v[0] for k, v in parse_qs(url.query).items()}
            try:
                if url.path == "/api/state":
                    return self._send(200, app.snapshot())
                if url.path == "/api/events":
                    return self._events()
                if url.path == "/api/search":
                    kinds = set(filter(None, q.get("kinds", "").split(","))) or None
                    return self._send(200, app.game.search(q.get("q", ""), kinds=kinds) + builds.unlisted(
                        app.game, app.db["builds"], q.get("q", ""), kinds) if app.game.ready else [])
                if url.path == "/api/info":
                    return self._send(200, app.game.info(q.get("name", "")) if app.game.ready
                                           else {"error": "Game data is still loading."})
                if url.path == "/api/tierlist":
                    return self._send(200, app.tierlist())
                if url.path == "/api/fissure_relics":
                    tier = q.get("tier", "")
                    if tier not in ("Lith", "Meso", "Neo", "Axi", "Requiem"):
                        return self._send(400, {"error": "Pick Lith, Meso, Neo, Axi or Requiem."})
                    return self._send(200, app.fissure_relics(tier))
                if url.path == "/api/build":
                    rep = app.build_report(q.get("id", ""))
                    return self._send(404 if rep.get("error") == "No such build." else 200, rep)
                if url.path == "/api/builds_for":
                    return self._send(200, app.find_builds(q.get("name", "")))
                if url.path == "/api/prices":
                    slugs = [s for s in q.get("slugs", "").split(",") if s]
                    return self._send(200, app.lowest_prices(slugs) if app.game.ready else {})
                if url.path == "/api/guide":
                    g = app.guide(q.get("id", ""))
                    return self._send(200 if g else 404, g or {"error": "No such guide."})
                if url.path == "/api/node":
                    return self._send(200, app.node_report(q.get("id"), q.get("name")))
                if url.path == "/api/market":
                    slug = q.get("slug", "")
                    if slug not in app.game.market:
                        return self._send(404, {"error": "Unknown item."})
                    rank = int(q["rank"]) if q.get("rank", "").isdigit() else None
                    if rank is None and app.game.market[slug].get("maxRank"):
                        rank = 0  # rankable items: compare unranked with unranked, never mix ranks
                    rep = market.item_report(slug, app.game.market[slug]["name"], app.settings, rank)
                    rep["rank"] = rank
                    rep["item"] = app.game.market[slug]
                    return self._send(200, rep)
                if url.path == "/api/market/search":
                    term = q.get("q", "").lower().strip()
                    hits = [m for m in app.game.market.values()
                            if term and (term in m["name"].lower() or term in (m.get("aka") or "").lower())]
                    hits.sort(key=lambda m: (not m["name"].lower().startswith(term), len(m["name"])))
                    return self._send(200, hits[:15])
                if url.path == "/api/achievements":
                    return self._send(200, app.achievement_list(None, engine_mr(app)))
                if url.path == "/api/baro":
                    return self._send(200, app.baro_report())
                if url.path == "/api/relic":
                    return self._send(200, app.relic_report(q.get("name")))
                if url.path == "/api/riven/weapons":
                    return self._send(200, app.riven_weapons())
                if url.path == "/api/riven/attributes":
                    return self._send(200, app.riven_attributes())
                if url.path == "/api/relics":
                    # "Axi A17 Relic" or "axi a17 radiant" as the game writes it; A2 before A10
                    term = " ".join(re.sub(r"\b(relic|intact|exceptional|flawless|radiant)\b", " ",
                                           q.get("q", "").lower()).split())
                    names = [r for r in app.game.relics if term in r.lower()] if app.game.ready else []
                    names.sort(key=lambda r: (app.game.relics[r]["vaulted"],
                                              [int(t) if t.isdigit() else t for t in re.split(r"(\d+)", r)]))
                    return self._send(200, [{"name": r, "vaulted": app.game.relics[r]["vaulted"]} for r in names[:30]])
                return self._static(url.path)
            except (urllib.error.URLError, TimeoutError, OSError) as e:
                return self._send(502, {"error": str(e) if isinstance(e, net.Busy) else
                                        f"Couldn't reach the service ({e.__class__.__name__}). Try again in a moment."})
            except Exception as e:
                store.log_error(f"GET {url.path} failed", e)
                return self._send(500, {"error": "Something went wrong; details are in errors.log."})

        def _static(self, path):
            rel = "index.html" if path in ("/", "") else path.lstrip("/")
            target = (WEB / rel).resolve()
            if WEB not in target.parents or not target.is_file():
                return self._send(404, {"error": "not found"})
            ctype = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
            if ctype.startswith("text/"):
                ctype += "; charset=utf-8"
            csp = ("default-src 'self'; "
                   "img-src 'self' data: https://cdn.warframestat.us https://raw.githubusercontent.com "
                   "https://warframe.market https://cdn.cloudflare.steamstatic.com; "
                   "style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'")
            return self._send(200, target.read_bytes(), ctype, {"Content-Security-Policy": csp})

        def _events(self):
            first = json.dumps(app.snapshot(), ensure_ascii=False, default=str)  # fails before any header is sent
            q = app.subscribe()
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Connection", "keep-alive")
            self.end_headers()
            try:
                self.wfile.write(f"event: state\ndata: {first}\n\n".encode("utf-8"))
                self.wfile.flush()
                while not app._stop.is_set():
                    try:
                        kind, data = q.get(timeout=15)
                        self.wfile.write(f"event: {kind}\ndata: {data}\n\n".encode("utf-8"))
                    except queue.Empty:
                        self.wfile.write(b": ping\n\n")
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
                pass
            finally:
                app.unsubscribe(q)
                self.close_connection = True

        # ---------- POST ----------
        def do_POST(self):
            if not self._host_ok() or self.headers.get("X-Coach") != "1":
                return self._send(403, {"error": "forbidden"})
            url = urlparse(self.path)
            try:
                body = self._body()
                if url.path == "/api/player":
                    return self._send(200, app.apply(body))
                if url.path == "/api/settings":
                    return self._send(200, app.set_settings(body))
                if url.path == "/api/riven/report":
                    return self._send(200, app.riven_report(body))
                if url.path == "/api/build/import":
                    return self._send(200, app.import_build(body))
                if url.path == "/api/refresh":
                    what = body.get("what")
                    if what == "world":
                        threading.Thread(target=app.world.refresh, daemon=True).start()
                    elif what == "game":
                        threading.Thread(target=lambda: (app.game.load(force=True), app.changed("game")),
                                         daemon=True).start()
                    return self._send(200, {"ok": True})
                if url.path == "/api/update":
                    if not getattr(app, "updater", None):
                        return self._send(200, {"ok": False, "error": "Updates aren't running."})
                    if body.get("action") == "restart":
                        app.updater.restart(hidden=body.get("hidden") is True)
                    else:
                        threading.Thread(target=app.updater.check, kwargs={"manual": True}, daemon=True).start()
                    return self._send(200, {"ok": True})
                if url.path == "/api/travel":  # run the travel macro to a node now (Settings' test button)
                    if not MACRO:  # published builds don't carry it
                        return self._send(200, app.travel_to({}))
                    target = {k: str(body[k]) for k in ("planet", "node", "id") if body.get(k)}
                    if not target.get("planet"):
                        target = (app.route().get("target") or {})
                    if isinstance(body.get("steel"), bool):  # true/false sets the Steel Path switch first
                        target = dict(target, steel=body["steel"])
                    if not target:
                        return self._send(200, {"ok": False, "text": "Your next step has no star chart node."})
                    return self._send(200, app.travel_to(target, start=bool(body.get("start")),
                                                         skip_esc=bool(body.get("skip_esc"))))
                if url.path == "/api/route":
                    threading.Thread(target=app.show_route, daemon=True).start()
                    return self._send(200, {"ok": True})
                if url.path == "/api/window":
                    if app.window:
                        return self._send(200, app.window.command(body.get("action"), body))
                    return self._send(200, {"ok": False, "error": "Running without a window."})
                return self._send(404, {"error": "not found"})
            except (ValueError, TypeError, KeyError, OverflowError) as e:
                return self._send(400, {"error": f"Bad request: {e}"})
            except (urllib.error.URLError, TimeoutError) as e:  # a site down, or asking us to slow down
                return self._send(502, {"error": str(e) if isinstance(e, net.Busy) else
                                        f"Couldn't reach the service ({e.__class__.__name__}). Try again in a moment."})
            except Exception as e:
                store.log_error(f"POST {url.path} failed", e)
                return self._send(500, {"error": "Something went wrong; details are in errors.log."})

    return Handler


def serve(app, port):
    httpd = ThreadingHTTPServer(("127.0.0.1", port), make_handler(app, port))
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd
