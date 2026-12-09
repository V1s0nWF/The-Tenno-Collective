"""The Tenno Collective: run this to start the coach window and the in-game HUD.

    py -3 wf_coach.py              # coach window + HUD
    py -3 wf_coach.py --no-window  # server only; open http://127.0.0.1:43117 yourself
"""
import argparse
import json
import signal
import subprocess
import sys
import threading
import time
import urllib.request

from coach import APP_NAME, VERSION, store
from coach.app import App
from coach.server import serve

PORT = 43117


def tell_running_copy(port):
    req = urllib.request.Request(f"http://127.0.0.1:{port}/api/window", data=json.dumps({"action": "show"}).encode(),
                                 headers={"Content-Type": "application/json", "X-Coach": "1"})
    try:
        urllib.request.urlopen(req, timeout=3).read()
        return True
    except OSError:
        return False


def main():
    ap = argparse.ArgumentParser(description=APP_NAME)
    ap.add_argument("--port", type=int, default=PORT)
    ap.add_argument("--no-window", action="store_true", help="only run the local server")
    ap.add_argument("--hidden", action="store_true", help="start in the tray without opening the coach window")
    ap.add_argument("--restarted", action="store_true", help=argparse.SUPPRESS)  # started by "Restart to update"
    args = ap.parse_args()

    from coach import winapp
    winapp.dpi_aware()
    # Only the windowed coach is single-instance; a --no-window test server on another port may run beside it.
    if not args.no_window and not winapp.single_instance():
        if not args.restarted and tell_running_copy(args.port):
            return
        for _ in range(40 if args.restarted else 8):  # a copy that is just quitting still holds the lock
            time.sleep(0.5)
            if winapp.single_instance():
                break
        else:
            print(f"{APP_NAME} is already running.")
            return

    app = App()
    try:
        httpd = serve(app, args.port)
    except OSError as e:
        msg = f"Port {args.port} is busy ({e}). Close the other program or start with --port 43118."
        store.log_error(msg)
        print(msg)
        return
    from coach.updater import Updater
    app.updater = Updater(app)
    app.start()
    threading.Thread(target=app.updater.run, daemon=True).start()
    if not args.no_window:
        from coach.hud import Hud
        from coach.tray import Tray
        app.hud = Hud(app)
        app.hud.start()
        app.window = winapp.Windows(app, args.port)
        app.window.start(open_main=not args.hidden)
        app.tray = Tray(app)
        app.tray.start()
    signal.signal(signal.SIGINT, lambda *_: app.stop())
    if sys.stdout:
        print(f"{APP_NAME} {VERSION} running at http://127.0.0.1:{args.port}  (F8 HUD, F9 coach, Ctrl+C to quit)")
    try:
        while not app._stop.wait(0.5):
            pass
    finally:
        if app.window:
            app.window.close_all()
        if app.tray:
            app.tray.stop()
        httpd.shutdown()
        httpd.server_close()
        store.save("player.json", app.player)
        store.save("settings.json", app.settings)
        if app.relaunch:  # "Restart to update": the lock and the port are free now, so the new copy can't miss them
            winapp.release_instance()
            subprocess.Popen(app.relaunch, close_fds=True, creationflags=getattr(subprocess, "DETACHED_PROCESS", 0))


if __name__ == "__main__":
    main()
