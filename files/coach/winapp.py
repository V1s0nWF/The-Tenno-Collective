"""Windows side: opens the coach and the HUD as Edge app windows, keeps the HUD on top, global hotkeys.

Edge's --app mode gives a chromeless window with full GPU-accelerated CSS animations, and it ships with
Windows, so nothing extra is installed. Everything here is plain user32 through ctypes.
"""
import ctypes
import os
import shutil
import subprocess
import sys
import threading
import time
import webbrowser
from ctypes import wintypes as W
from pathlib import Path

from . import APP_NAME, store

user32 = ctypes.WinDLL("user32", use_last_error=True)
kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
gdi32 = ctypes.WinDLL("gdi32", use_last_error=True)

LONG_PTR = ctypes.c_ssize_t
GWL_STYLE, GWL_EXSTYLE = -16, -20
WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_APPWINDOW = 0x80, 0x8, 0x40000
WS_EX_LAYERED, WS_EX_TRANSPARENT, WS_EX_NOACTIVATE = 0x80000, 0x20, 0x08000000
HWND_TOPMOST, HWND_NOTOPMOST = W.HWND(-1), W.HWND(-2)
SWP_NOSIZE, SWP_NOMOVE, SWP_NOZORDER, SWP_NOACTIVATE, SWP_FRAMECHANGED = 0x1, 0x2, 0x4, 0x10, 0x20
FRAME_STYLES = 0x00C00000 | 0x00040000  # WS_CAPTION | WS_THICKFRAME
SW_HIDE, SW_SHOW, SW_RESTORE = 0, 5, 9
WM_HOTKEY, WM_CLOSE = 0x0312, 0x0010
MOD_NOREPEAT = 0x4000
VK = {f"F{i}": 0x6F + i for i in range(1, 13)}
MODIFIERS = (0x10, 0x11, 0x12, 0x5B, 0x5C)  # Shift, Ctrl, Alt, Windows keys: Alt+F9 isn't our F9
RENDER_CLASS = "Chrome_RenderWidgetHostHWND"  # the child window that holds the page inside an Edge window

user32.GetWindowLongPtrW.restype = LONG_PTR
user32.GetWindowLongPtrW.argtypes = [W.HWND, ctypes.c_int]
user32.SetWindowLongPtrW.restype = LONG_PTR
user32.SetWindowLongPtrW.argtypes = [W.HWND, ctypes.c_int, LONG_PTR]
user32.SetWindowPos.argtypes = [W.HWND, W.HWND, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, W.UINT]
user32.GetWindowTextW.argtypes = [W.HWND, W.LPWSTR, ctypes.c_int]
user32.GetClassNameW.argtypes = [W.HWND, W.LPWSTR, ctypes.c_int]
user32.IsWindowVisible.argtypes = [W.HWND]
user32.IsWindow.argtypes = [W.HWND]
user32.ShowWindow.argtypes = [W.HWND, ctypes.c_int]
user32.SetForegroundWindow.argtypes = [W.HWND]
user32.GetWindowRect.argtypes = [W.HWND, ctypes.POINTER(W.RECT)]
user32.PostMessageW.argtypes = [W.HWND, W.UINT, W.WPARAM, W.LPARAM]
user32.GetForegroundWindow.restype = W.HWND
user32.GetWindowThreadProcessId.argtypes = [W.HWND, ctypes.POINTER(W.DWORD)]
user32.RegisterHotKey.argtypes = [W.HWND, ctypes.c_int, W.UINT, W.UINT]
user32.UnregisterHotKey.argtypes = [W.HWND, ctypes.c_int]
user32.PeekMessageW.argtypes = [ctypes.POINTER(W.MSG), W.HWND, W.UINT, W.UINT, W.UINT]
user32.SetLayeredWindowAttributes.argtypes = [W.HWND, W.COLORREF, ctypes.c_ubyte, W.DWORD]
user32.IsIconic.argtypes = [W.HWND]
user32.GetCursorPos.argtypes = [ctypes.POINTER(W.POINT)]
user32.SetWindowRgn.argtypes = [W.HWND, W.HRGN, W.BOOL]
user32.GetWindowRgn.argtypes = [W.HWND, W.HRGN]
user32.GetAsyncKeyState.argtypes = [ctypes.c_int]
user32.GetAsyncKeyState.restype = ctypes.c_short
user32.AttachThreadInput.argtypes = [W.DWORD, W.DWORD, W.BOOL]
user32.BringWindowToTop.argtypes = [W.HWND]
user32.SwitchToThisWindow.argtypes = [W.HWND, W.BOOL]
user32.SwitchToThisWindow.restype = None
user32.MsgWaitForMultipleObjects.argtypes = [W.DWORD, ctypes.c_void_p, W.BOOL, W.DWORD, W.DWORD]
QS_WAKE = 0x0080 | 0x0008 | 0x0040  # QS_HOTKEY | QS_POSTMESSAGE | QS_SENDMESSAGE: wake the key loop at once
gdi32.CreateRectRgn.argtypes = [ctypes.c_int] * 4
gdi32.CreateRectRgn.restype = W.HRGN
gdi32.GetRgnBox.argtypes = [W.HRGN, ctypes.POINTER(W.RECT)]
gdi32.DeleteObject.argtypes = [W.HGDIOBJ]
kernel32.OpenProcess.restype = W.HANDLE
kernel32.QueryFullProcessImageNameW.argtypes = [W.HANDLE, W.DWORD, W.LPWSTR, ctypes.POINTER(W.DWORD)]
kernel32.CloseHandle.argtypes = [W.HANDLE]
kernel32.GetCurrentThreadId.restype = W.DWORD
EnumWindowsProc = ctypes.WINFUNCTYPE(W.BOOL, W.HWND, W.LPARAM)

OLD_NAME = "Warframe Coach"  # the app's name up to 1.1.5: old shortcuts, and a page that hasn't reloaded yet
MAIN_TITLE, HUD_TITLE = APP_NAME, f"{APP_NAME} HUD"


CODE = Path(os.environ.get("WARFRAME_COACH_CODE") or Path(__file__).resolve().parent.parent)


def _target():
    if getattr(sys, "frozen", False):
        return sys.executable, "", str(Path(sys.executable).parent)
    pyw = Path(sys.executable).with_name("pythonw.exe")
    return str(pyw if pyw.exists() else (shutil.which("pyw") or sys.executable)), f'"{CODE / "wf_coach.py"}"', str(CODE)


def shortcut_dirs():
    """Where the coach's shortcuts go: the Desktop (wherever Windows keeps it), the Start menu and its Startup
    folder."""
    apps = Path(os.environ.get("APPDATA", "")) / "Microsoft" / "Windows" / "Start Menu" / "Programs"
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER,
                            r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders") as k:
            desktop = Path(os.path.expandvars(winreg.QueryValueEx(k, "Desktop")[0]))
    except OSError:
        desktop = Path.home() / "Desktop"
    return desktop, apps, apps / "Startup"


def rename_shortcuts():
    """Shortcuts made under the app's old name take the new one. Renaming keeps what each one starts."""
    for folder in shortcut_dirs():
        old, new = folder / f"{OLD_NAME}.lnk", folder / f"{APP_NAME}.lnk"
        try:
            if old.exists() and new.exists():
                old.unlink()
            elif old.exists():
                old.rename(new)
        except OSError:
            pass  # a file in use or a locked folder: the old name stays, and it still works


def startup_shortcut(on):
    """Start the coach quietly in the tray when Windows starts (a shortcut in the Startup folder)."""
    folder = shortcut_dirs()[2]
    (folder / f"{OLD_NAME}.lnk").unlink(missing_ok=True)
    if not on:
        (folder / f"{APP_NAME}.lnk").unlink(missing_ok=True)
        return []
    return create_shortcuts(folders=[str(folder)], extra_args="--hidden")


def startup_enabled():
    return any((shortcut_dirs()[2] / f"{name}.lnk").exists() for name in (APP_NAME, OLD_NAME))


def create_shortcuts(folders=None, extra_args=""):
    """Desktop and Start menu shortcuts with the app's name (no console window). Returns their paths."""
    target, args, workdir = _target()
    args = f"{args} {extra_args}".strip()
    # Every value travels in an environment variable, so no path (an apostrophe in a user name...) is ever parsed as
    # code.
    dirs = ("$env:WFC_DIRS -split '\\|'" if folders else
            "@([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))")
    ps = ("$ws = New-Object -ComObject WScript.Shell; "
          f"foreach ($d in {dirs}) {{ "
          "$p = Join-Path $d ($env:WFC_NAME + '.lnk'); $s = $ws.CreateShortcut($p); $s.TargetPath = $env:WFC_TARGET; "
          "$s.Arguments = $env:WFC_ARGS; $s.WorkingDirectory = $env:WFC_DIR; $s.IconLocation = $env:WFC_ICON + ',0'; "
          "$s.Description = $env:WFC_NAME; $s.Save(); Write-Output $p }")
    env = dict(os.environ, WFC_NAME=APP_NAME, WFC_TARGET=target, WFC_ARGS=args, WFC_DIR=workdir,
               WFC_ICON=str(CODE / "assets" / "coach.ico"),
               WFC_DIRS="|".join(folders or []))
    r = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps], env=env,
                       capture_output=True, text=True, timeout=60,
                       creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if r.returncode:
        raise OSError(r.stderr.strip() or "PowerShell couldn't make the shortcuts")
    return [line for line in r.stdout.splitlines() if line.strip()]


def dpi_aware():
    try:
        user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))  # per-monitor v2
    except (AttributeError, OSError):
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(2)
        except (AttributeError, OSError):
            pass


_mutex = None


def single_instance(name="Local\\WarframeCoach"):
    """True if no other coach runs. The handle stays open for the life of the process (or release_instance)."""
    global _mutex
    kernel32.CreateMutexW.restype = W.HANDLE
    h = kernel32.CreateMutexW(None, False, name)
    if ctypes.get_last_error() == 183:  # ERROR_ALREADY_EXISTS
        kernel32.CloseHandle(h)  # or our own handle would keep the lock alive after the other copy quits
        return False
    _mutex = h
    return True


def release_instance():
    global _mutex
    if _mutex:
        kernel32.CloseHandle(_mutex)
        _mutex = None


def virtual_screen():
    """(x, y, width, height) of the desktop across every monitor."""
    m = user32.GetSystemMetrics
    return m(76), m(77), m(78) or m(0), m(79) or m(1)


def find_edge():
    for base in (os.environ.get("ProgramFiles(x86)"), os.environ.get("ProgramFiles"), os.environ.get("LOCALAPPDATA")):
        if base:
            p = os.path.join(base, "Microsoft", "Edge", "Application", "msedge.exe")
            if os.path.isfile(p):
                return p
    return shutil.which("msedge")


def window_text(hwnd):
    buf = ctypes.create_unicode_buffer(256)
    user32.GetWindowTextW(hwnd, buf, 256)
    return buf.value


# The coach's window only ever shows its own page: no add-ons, account sync or background downloads. Without these,
# Edge signed the window's private profile in, synced the player's extensions and bookmarks into it and grew it to
# ~900 MB. (Edge still marks the profile signed in: only system-wide policies stop that, and nothing syncs.)
EDGE_QUIET = ["--disable-extensions", "--disable-sync", "--disable-component-update", "--disable-background-networking"]


OLD_PROFILES = ("edge-profile",)  # up to 1.1.4: Edge filled it with synced add-ons and its own downloads (~900 MB)


def clear_old_profiles(home):
    """Delete the Edge folders older coaches used. One that Edge still has open can't be renamed, so it waits for a
    later start, and a delete cut short is finished then too. True when none is left."""
    for name in OLD_PROFILES:
        old, trash = home / name, home / f"{name}.delete"
        try:
            if old.exists():
                if trash.exists():
                    shutil.rmtree(trash, ignore_errors=True)
                old.rename(trash)
        except OSError:
            continue  # Edge is still running with it
        shutil.rmtree(trash, ignore_errors=True)
    return not any((home / n).exists() or (home / f"{n}.delete").exists() for n in OLD_PROFILES)


def browser_tab(title):
    """Without Edge the coach opens as a tab in the player's browser: the window showing it, if that tab is the one
    in front ("The Tenno Collective - Google Chrome", "The Tenno Collective — Mozilla Firefox")."""
    found = []

    def cb(hwnd, _):
        if window_text(hwnd).startswith((f"{title} - ", f"{title} — ")) and user32.IsWindowVisible(hwnd):
            found.append(hwnd)
        return True
    user32.EnumWindows(EnumWindowsProc(cb), 0)
    return found[0] if found else None


def find_window(title):
    """The coach's Edge window: a Chrome-class window with exactly this title (or one of these titles)."""
    titles = (title,) if isinstance(title, str) else tuple(title)
    found = []

    def cb(hwnd, _):
        if window_text(hwnd) in titles:
            cls = ctypes.create_unicode_buffer(64)
            user32.GetClassNameW(hwnd, cls, 64)
            if cls.value.startswith("Chrome_WidgetWin"):
                found.append(hwnd)
        return True
    user32.EnumWindows(EnumWindowsProc(cb), 0)
    return found[0] if found else None


_last_proc = (None, "")  # ((hwnd, pid), name): the HUD and the hotkeys ask about the same window ~20 times a second


def process_name(hwnd):
    global _last_proc
    pid = W.DWORD()
    user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    key = (hwnd, pid.value)
    cached = _last_proc
    if cached[0] == key:
        return cached[1]
    name = ""
    h = kernel32.OpenProcess(0x1000, False, pid.value)  # PROCESS_QUERY_LIMITED_INFORMATION
    if h:
        try:
            buf = ctypes.create_unicode_buffer(520)
            size = W.DWORD(520)
            if kernel32.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(size)):
                name = os.path.basename(buf.value).lower()
        finally:
            kernel32.CloseHandle(h)
    _last_proc = (key, name)
    return name


def game_running():
    """Is Warframe open, in front or not? Its window belongs to Warframe.x64.exe."""
    found = []

    def cb(hwnd, _):
        if user32.IsWindowVisible(hwnd) and process_name(hwnd).startswith("warframe"):
            found.append(hwnd)
            return False  # found it: stop looking
        return True
    user32.EnumWindows(EnumWindowsProc(cb), 0)
    return bool(found)


def rect(hwnd):
    r = W.RECT()
    user32.GetWindowRect(hwnd, ctypes.byref(r))
    return r.left, r.top, r.right - r.left, r.bottom - r.top


def cursor():
    pt = W.POINT()
    return (pt.x, pt.y) if user32.GetCursorPos(ctypes.byref(pt)) else None


user32.OpenClipboard.argtypes = [W.HWND]
user32.SetClipboardData.argtypes = [W.UINT, ctypes.c_void_p]
user32.SetClipboardData.restype = ctypes.c_void_p
kernel32.GlobalAlloc.argtypes = [W.UINT, ctypes.c_size_t]
kernel32.GlobalAlloc.restype = ctypes.c_void_p
kernel32.GlobalLock.argtypes = [ctypes.c_void_p]
kernel32.GlobalLock.restype = ctypes.c_void_p
kernel32.GlobalUnlock.argtypes = [ctypes.c_void_p]
kernel32.GlobalFree.argtypes = [ctypes.c_void_p]


def set_clipboard(text):
    """Put text on the clipboard. Called only from the player's own key or button press."""
    data = ctypes.create_unicode_buffer(text)
    for _ in range(10):  # another program may hold the clipboard for a moment
        if user32.OpenClipboard(None):
            break
        time.sleep(0.05)
    else:
        return False
    try:
        user32.EmptyClipboard()
        h = kernel32.GlobalAlloc(0x0002, ctypes.sizeof(data))  # GMEM_MOVEABLE
        p = kernel32.GlobalLock(h) if h else None
        if not p:
            return False
        ctypes.memmove(p, data, ctypes.sizeof(data))
        kernel32.GlobalUnlock(h)
        if not user32.SetClipboardData(13, h):  # CF_UNICODETEXT; on success the clipboard owns the memory
            kernel32.GlobalFree(h)
            return False
        return True
    finally:
        user32.CloseClipboard()


def dpi(hwnd):
    try:
        return user32.GetDpiForWindow(hwnd) or 96
    except AttributeError:  # before Windows 10
        return 96


def content_box(hwnd):
    """Where the page sits inside an Edge window, in window coordinates (l, t, r, b), or None before it exists.

    Edge paints its title bar itself, above the page, so trimming the window to this box hides the title bar
    and Windows' border while the page stays untouched."""
    wl, wt, _, _ = rect(hwnd)
    found = []

    def cb(child, _):
        cls = ctypes.create_unicode_buffer(64)
        user32.GetClassNameW(child, cls, 64)
        if cls.value == RENDER_CLASS and user32.IsWindowVisible(child):
            found.append(rect(child))
        return True
    user32.EnumChildWindows(hwnd, EnumWindowsProc(cb), 0)
    if not found:
        return None
    cl, ct, cw, ch = max(found, key=lambda r: r[2] * r[3])
    return cl - wl, ct - wt, cl - wl + cw, ct - wt + ch


def region_box(hwnd):
    """The part of the window Windows shows, as (l, t, r, b), or None when it shows all of it."""
    rgn = gdi32.CreateRectRgn(0, 0, 0, 0)
    try:
        if not user32.GetWindowRgn(hwnd, rgn):  # ERROR: the window has no region
            return None
        r = W.RECT()
        gdi32.GetRgnBox(rgn, ctypes.byref(r))
        return r.left, r.top, r.right, r.bottom
    finally:
        gdi32.DeleteObject(rgn)


def set_frame(hwnd, on):
    """Give the window its Windows title bar and border back (on) or take them away. Windows 11 draws the title
    bar and a 1px border outside any window region, so trimming alone left a grey frame around the page.
    Returns True when the style changed."""
    style = user32.GetWindowLongPtrW(hwnd, GWL_STYLE)
    new = style | FRAME_STYLES if on else style & ~FRAME_STYLES
    if new == style:
        return False
    user32.SetWindowLongPtrW(hwnd, GWL_STYLE, new)
    user32.SetWindowPos(hwnd, None, 0, 0, 0, 0,
                        SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED)
    return True


DWMWA_SYSTEMBACKDROP_TYPE = 38  # Windows 11 22H2+: 1 none, 2 Mica (what Edge picks for its windows)


def backdrop(hwnd):
    """The window's Windows 11 backdrop type, or None where Windows has no such setting."""
    now = W.DWORD()
    try:
        hr = ctypes.windll.dwmapi.DwmGetWindowAttribute(W.HWND(hwnd), DWMWA_SYSTEMBACKDROP_TYPE, ctypes.byref(now), 4)
    except (OSError, AttributeError):
        return None
    return now.value if hr == 0 else None


def set_backdrop(hwnd, on):
    """Give the window Edge's Mica backdrop back (on) or switch it off. Windows paints the backdrop over the whole
    window rectangle, outside any window region, so with the frame trimmed off it showed as a dark grey band around
    the page. Returns True when it changed."""
    want = 2 if on else 1
    if backdrop(hwnd) in (None, want):
        return False
    v = W.DWORD(want)
    return ctypes.windll.dwmapi.DwmSetWindowAttribute(W.HWND(hwnd), DWMWA_SYSTEMBACKDROP_TYPE, ctypes.byref(v), 4) == 0


def set_region(hwnd, box):
    """Show only `box` of the window; None shows all of it again. Windows owns the region once it's set."""
    rgn = gdi32.CreateRectRgn(*box) if box else None
    if not user32.SetWindowRgn(hwnd, rgn, True) and rgn:
        gdi32.DeleteObject(rgn)


def bring_to_front(hwnd, keep_top=False):
    """Show the window above a borderless game and give it the keyboard and mouse. Returns how that worked
    ("direct", "attached", "switch") or "" when Windows refused: then it's only shown on top.

    Windows lets a program take the front only if it had the user's last input (a hotkey counts, until the next
    mouse move goes to the game) or if the focus lock has run out (on the user's PC it's set to 25 days). So each
    try is checked (SetForegroundWindow can say yes and change nothing), then the input queues of the window in
    front and of ours are briefly shared, which lets the call through (no keys or clicks are sent), and last the
    call Alt+Tab itself uses."""
    if user32.IsIconic(hwnd):
        user32.ShowWindow(hwnd, SW_RESTORE)
    elif not user32.IsWindowVisible(hwnd):
        user32.ShowWindow(hwnd, SW_SHOW)
    flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE
    user32.SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, flags)
    if not keep_top:
        user32.SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, flags)  # still above the game, just not pinned
    if user32.SetForegroundWindow(hwnd) and user32.GetForegroundWindow() == hwnd:
        return "direct"
    me = kernel32.GetCurrentThreadId()
    threads = {user32.GetWindowThreadProcessId(user32.GetForegroundWindow(), None),
               user32.GetWindowThreadProcessId(hwnd, None)} - {0, me}
    attached = [t for t in threads if user32.AttachThreadInput(me, t, True)]
    try:
        user32.BringWindowToTop(hwnd)
        user32.SetForegroundWindow(hwnd)
    finally:
        for t in attached:
            user32.AttachThreadInput(me, t, False)
    if user32.GetForegroundWindow() == hwnd:
        return "attached"
    user32.SwitchToThisWindow(hwnd, True)
    for _ in range(10):  # it may land a moment later
        if user32.GetForegroundWindow() == hwnd:
            return "switch"
        time.sleep(0.01)
    return ""


class Win32:
    """The few window calls the HUD needs (same approach as the PoE2 coach's overlay)."""

    def root(self, window_id):
        user32.GetAncestor.argtypes, user32.GetAncestor.restype = [W.HWND, W.UINT], W.HWND
        return user32.GetAncestor(window_id, 2) or window_id

    def _ex(self, window_id, add, remove=0):
        hwnd = self.root(window_id)
        style = user32.GetWindowLongPtrW(hwnd, GWL_EXSTYLE)
        wanted = (style | add) & ~remove
        if wanted != style:
            user32.SetWindowLongPtrW(hwnd, GWL_EXSTYLE, wanted)

    def click_through(self, window_id, on=True):
        """Clicks pass through to the game and the HUD never takes focus."""
        base = WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE
        self._ex(window_id, base | WS_EX_TRANSPARENT if on else base, 0 if on else WS_EX_TRANSPARENT)

    def catch_clicks(self, window_id):
        """Clicks land on the HUD (to drag it) but it still never takes focus from the game."""
        self._ex(window_id, WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, WS_EX_TRANSPARENT)

    def move(self, window_id, x, y):
        user32.SetWindowPos(self.root(window_id), None, x, y, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE | 0x4)

    def foreground(self):
        return user32.GetForegroundWindow() or 0

    def cursor(self):
        pt = W.POINT()
        return (pt.x, pt.y) if user32.GetCursorPos(ctypes.byref(pt)) else None


class Windows:
    """Opens and manages the borderless coach window; F9 shows/hides it, F8 toggles the HUD, F7 shows directions."""

    def __init__(self, app, port):
        self.app = app
        self.port = port
        self.edge = find_edge()
        self.profile = str(store.HOME / "edge-window")  # its own Edge folder, started with EDGE_QUIET from day one
        self.main = None
        self.pinned = False   # "On top" in the coach's side bar
        self._stop = threading.Event()
        self._keys = {}
        self._failed = {}     # hotkey id -> (key, when we last tried it)
        self.taken = set()    # keys another program holds: Settings says so
        self._fired = {}      # hotkey id -> when it last fired (one press can arrive both ways)
        self._held = set()    # hotkey ids whose key is down right now
        self._down = lambda vk: user32.GetAsyncKeyState(vk) & 0x8000
        self.last_key = None  # the last hotkey and how it arrived, for troubleshooting (/api/state)
        self.last_focus = None  # how F9 last got the coach to the front
        self._launched = 0.0

    def _launch(self, path, size, pos=None):
        url = f"http://127.0.0.1:{self.port}{path}"
        if not self.edge:  # a plain browser tab: no use for the borderless window's own move/hide/close bar
            webbrowser.open(url.removesuffix("?app=1"))
            return
        args = [self.edge, f"--app={url}", f"--user-data-dir={self.profile}", f"--window-size={size[0]},{size[1]}",
                "--no-first-run", "--no-default-browser-check",
                "--disable-features=Translate,msEdgeSidebarV2"] + EDGE_QUIET
        if pos:
            args.append(f"--window-position={pos[0]},{pos[1]}")
        subprocess.Popen(args, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0), close_fds=True)

    def open_main(self):
        hwnd = find_window((MAIN_TITLE, OLD_NAME))
        if hwnd:
            self.main = hwnd
            return self.focus_main()
        tab = None if self.edge else browser_tab(MAIN_TITLE)
        if tab:  # never self.main: that would trim the player's browser window
            return bring_to_front(tab)
        self._launched = time.monotonic()  # the loop looks for the new window often, to trim it quickly
        self._launch("/?app=1", (1360, 880))  # ?app=1: the page shows its own move/hide/close controls
        self._check_updates()

    def _check_updates(self):
        """Opening the coach looks for a newer version (at most every 10 minutes)."""
        if getattr(self.app, "updater", None):
            self.app.updater.check_soon()

    def start(self, open_main=True):
        threading.Thread(target=clear_old_profiles, args=(store.HOME,), name="old-edge-folders", daemon=True).start()
        rename_shortcuts()  # a few file checks: shortcuts from when it was called Warframe Coach
        if open_main:
            self.open_main()
        threading.Thread(target=self._loop, daemon=True).start()

    def apply_settings(self, settings):
        self._register_keys(settings.get("hotkeys", {}))
        self._frame(force=True)

    def command(self, action, body):
        if action == "show":
            self.open_main()
        elif action == "hud" and getattr(self.app, "hud", None):
            self.app.hud.toggle()
        elif action == "hud-move" and getattr(self.app, "hud", None):
            self.app.hud.move_mode(True)
        elif action == "hud-window":  # the same HUD as a normal window, e.g. for a second monitor
            self._launch("/?hud=1", (400, 320))
        elif action == "top" and self.main and user32.IsWindow(self.main):
            self.pinned = bool(body.get("value"))
            user32.SetWindowPos(self.main, HWND_TOPMOST if self.pinned else HWND_NOTOPMOST, 0, 0, 0, 0,
                                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
        elif action == "drag":  # the page's top bar or corner was pressed: follow the mouse until it's released
            threading.Thread(target=self._drag, args=(body.get("mode") == "resize",), daemon=True).start()
        elif action == "hide" and self.main and user32.IsWindow(self.main):
            user32.ShowWindow(self.main, SW_HIDE)
        elif action == "close":
            self.close_all()
        elif action == "route":
            self.app.show_route()
        elif action == "shortcuts":
            return {"ok": True, "paths": create_shortcuts()}
        elif action == "open":  # links open in the player's own browser, not in the coach's app window
            url = str(body.get("url") or "")
            if not url.startswith(("https://", "http://")):
                return {"ok": False, "error": "Only web links can be opened."}
            webbrowser.open(url)
        elif action == "startup":
            startup_shortcut(bool(body.get("value")))
            self.app.changed("settings")
            return {"ok": True, "on": startup_enabled()}
        elif action == "quit":
            threading.Timer(0.3, self.app.stop).start()
        return {"ok": True}

    def focus_main(self):
        if not self.main or not user32.IsWindow(self.main):
            self.main = None
            return self.open_main()
        how = bring_to_front(self.main, self.pinned)
        self.last_focus = {"how": how or "refused", "front": process_name(user32.GetForegroundWindow()),
                           "at": time.time()}  # for troubleshooting (/api/state lastFocus)
        if not how:
            store.log_error(f"F9: Windows kept {self.last_focus['front']} in front; the coach is only shown on top.")
        self._frame(force=True)
        self._check_updates()

    def toggle_main(self):
        h = self.main
        if h and user32.IsWindow(h) and user32.IsWindowVisible(h) and user32.GetForegroundWindow() == h:
            user32.ShowWindow(h, SW_HIDE)  # hidden, not minimized: it comes back without its frame flashing
        else:
            self.focus_main()

    def _frame(self, force=False):
        """Borderless: trim the Edge window to the page. Edge clears the trim when the window changes size, so
        the loop checks it a few times a second."""
        h = self.main
        if not (h and user32.IsWindow(h)) or user32.IsIconic(h):
            return
        if self.app.settings.get("frameless", True):
            set_frame(h, False)  # Edge may put these back (e.g. after a theme change): take them away again
            set_backdrop(h, False)
            want = content_box(h)
            if want and (force or region_box(h) != want):
                set_region(h, want)
        elif force:
            set_frame(h, True)
            set_backdrop(h, True)
            set_region(h, None)

    def _drag(self, resize):
        """Move (or resize) the borderless window while the mouse button stays down."""
        h, start = self.main, cursor()
        if not (h and start and user32.IsWindow(h)):
            return
        button = 0x02 if user32.GetSystemMetrics(23) else 0x01  # the physical left button, even if swapped
        x, y, w, hh = rect(h)
        least = dpi(h) / 96
        t0 = time.monotonic()
        while self._down(button) and time.monotonic() - t0 < 120:
            now = cursor() or start
            dx, dy = now[0] - start[0], now[1] - start[1]
            if resize:
                user32.SetWindowPos(h, None, 0, 0, max(int(760 * least), w + dx), max(int(520 * least), hh + dy),
                                    SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE)
                self._frame()
            else:
                user32.SetWindowPos(h, None, x + dx, y + dy, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE)
            time.sleep(0.008)
        self._frame(force=True)

    def close_all(self):
        if self.main and user32.IsWindow(self.main):
            user32.PostMessageW(self.main, WM_CLOSE, 0, 0)

    # ---------- hotkeys (only while Warframe or the coach is in front) ----------
    def _register_keys(self, hotkeys):
        self._wanted = {1: hotkeys.get("hud", "F8"), 2: hotkeys.get("panel", "F9"), 3: hotkeys.get("route", "F7"),
                        4: hotkeys.get("copy", "F10")}
        self.taken &= set(self._wanted.values())

    def _sync_keys(self, active):
        wanted = getattr(self, "_wanted", {1: "F8", 2: "F9", 3: "F7", 4: "F10"}) if active else {}
        for hid, key in list(self._keys.items()):
            if wanted.get(hid) != key:
                user32.UnregisterHotKey(None, hid)
                del self._keys[hid]
        now = time.monotonic()
        for hid, key in wanted.items():
            if hid in self._keys or key not in VK:
                continue
            last = self._failed.get(hid)
            if last and last[0] == key and now - last[1] < 10:
                continue  # taken: try again every 10 seconds, not 8 times a second
            if user32.RegisterHotKey(None, hid, MOD_NOREPEAT, VK[key]):
                self._keys[hid] = key
                self._failed.pop(hid, None)
                if key in self.taken:
                    self.taken.discard(key)
                    self.app.changed("hotkeys")
            else:
                self._failed[hid] = (key, now)
                if key not in self.taken:
                    self.taken.add(key)
                    store.log_error(f"Hotkey {key} is taken by another program; pick another in Settings.")
                    self.app.changed("hotkeys")

    def _fire(self, hid, via):
        now = time.monotonic()
        if now - self._fired.get(hid, 0) < 0.35:
            return  # the same press, seen both as a Windows hotkey and by the key check
        self._fired[hid] = now
        self.last_key = {"key": getattr(self, "_wanted", {}).get(hid), "via": via, "at": time.time()}
        if hid == 1 and getattr(self.app, "hud", None):
            self.app.hud.toggle()
        elif hid == 2:
            self.toggle_main()
        elif hid == 3:
            threading.Thread(target=self.app.show_route, daemon=True).start()
        elif hid == 4:
            threading.Thread(target=self.app.copy_deal, daemon=True).start()

    def _poll_keys(self):
        """Some games keep Windows hotkeys from firing while they're in front, so the keys' up/down state is read
        too. This only reads; nothing is ever sent to the game."""
        mods = any(self._down(vk) for vk in MODIFIERS)
        for hid, key in getattr(self, "_wanted", {}).items():
            down = key in VK and bool(self._down(VK[key]))
            if down and hid not in self._held and not mods:
                self._fire(hid, "key check")
            (self._held.add if down else self._held.discard)(hid)

    def _loop(self):
        """Own thread: tracks the coach window, keeps it borderless and handles the hotkeys."""
        self._register_keys(self.app.settings.get("hotkeys", {}))
        msg = W.MSG()
        n, active = 0, False
        while not self._stop.is_set() and not self.app._stop.is_set():
            n += 1
            if n % 4 == 1 or not active:  # about 8-10 times a second: what's in front, and the coach window's trim
                if not (self.main and user32.IsWindow(self.main)) and (
                        # once a second; often just after opening
                        n % 32 == 1 or time.monotonic() - self._launched < 10):
                    self.main = find_window((MAIN_TITLE, OLD_NAME))
                fg = user32.GetForegroundWindow()
                active = bool(fg) and (fg == self.main or process_name(fg).startswith("warframe"))
                self._sync_keys(active)
                self._frame()
            while user32.PeekMessageW(ctypes.byref(msg), None, 0, 0, 1):
                if msg.message == WM_HOTKEY:
                    self._fire(msg.wParam, "hotkey")
            if active:
                self._poll_keys()
            else:
                self._held.clear()
            # Sleep, but wake the moment a hotkey arrives: Windows lets the coach take the front only until the
            # player's next mouse move goes to the game. Neither in front: no keys to watch, check less often.
            user32.MsgWaitForMultipleObjects(0, None, False, 30 if active else 100, QS_WAKE)
        self._sync_keys(False)
