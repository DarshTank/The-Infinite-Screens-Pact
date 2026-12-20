"""OS integration: single instance, logs, autostart, "Open with" menu, file picker."""

from __future__ import annotations

import json
import logging
import logging.handlers
import os
import re
import socket
import subprocess
import sys
import threading
from collections.abc import Callable
from pathlib import Path

import platformdirs

from pact_agent.config import APP_ID, APP_NAME

log = logging.getLogger(__name__)

AUTOSTART_VALUE = "ScreensPact"
VIDEO_EXTS = (".mkv", ".mp4", ".avi", ".mov")


def data_dir() -> Path:
    p = Path(platformdirs.user_data_dir(APP_ID, appauthor=False))
    p.mkdir(parents=True, exist_ok=True)
    return p


def log_dir() -> Path:
    p = Path(platformdirs.user_log_dir(APP_ID, appauthor=False))
    p.mkdir(parents=True, exist_ok=True)
    return p


class _Redact(logging.Filter):
    """Belt and braces: never let a token or password reach a log file."""

    PAT = re.compile(r"(auth=|token=|password=|refresh_token=|id_token=)[^&\s\"']+", re.I)

    def filter(self, record: logging.LogRecord) -> bool:
        msg = record.getMessage()
        if self.PAT.search(msg):
            record.msg = self.PAT.sub(r"\1<redacted>", msg)
            record.args = ()
        return True


def setup_logging() -> Path:
    path = log_dir() / "agent.log"
    handler = logging.handlers.RotatingFileHandler(
        path, maxBytes=1_000_000, backupCount=3, encoding="utf-8"
    )
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    handler.addFilter(_Redact())
    root = logging.getLogger()
    root.setLevel(logging.INFO)
    root.addHandler(handler)
    if sys.stderr and not getattr(sys, "frozen", False):
        console = logging.StreamHandler()
        console.addFilter(_Redact())
        root.addHandler(console)
    # httpx logs full URLs (with ?auth=) at INFO.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)
    return path


def device_id() -> str:
    f = data_dir() / "device.json"
    try:
        return str(json.loads(f.read_text("utf-8"))["deviceId"])
    except (OSError, ValueError, KeyError):
        import secrets

        did = "a-" + secrets.token_hex(8)
        f.write_text(json.dumps({"deviceId": did}), "utf-8")
        return did


def open_path(path: Path | str) -> None:
    if sys.platform == "win32":
        os.startfile(str(path))  # type: ignore[attr-defined]
    elif sys.platform == "darwin":
        subprocess.Popen(["open", str(path)])
    else:
        subprocess.Popen(["xdg-open", str(path)])


# --------------------------------------------------------------------------- single instance


class SingleInstance:
    """First instance listens on 127.0.0.1; later launches hand it their arguments and exit."""

    def __init__(self, on_message: Callable[[dict], None]) -> None:
        self.on_message = on_message
        self.file = data_dir() / "instance.json"
        self._sock: socket.socket | None = None
        self._mutex = None

    def _acquire_mutex(self) -> bool:
        if sys.platform != "win32":
            return True
        import ctypes

        kernel32 = ctypes.windll.kernel32  # type: ignore[attr-defined]
        self._mutex = kernel32.CreateMutexW(None, False, f"Local\\{APP_ID}-agent")
        return kernel32.GetLastError() != 183  # ERROR_ALREADY_EXISTS

    def forward(self, message: dict) -> bool:
        """Try to hand `message` to a running instance. True if one took it."""
        try:
            port = int(json.loads(self.file.read_text("utf-8"))["port"])
            with socket.create_connection(("127.0.0.1", port), timeout=2) as s:
                s.sendall(json.dumps(message).encode() + b"\n")
            return True
        except (OSError, ValueError, KeyError):
            return False

    def claim(self) -> bool:
        """Become the instance. False if another is already running."""
        if not self._acquire_mutex():
            return False
        self._sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self._sock.bind(("127.0.0.1", 0))
        self._sock.listen(4)
        self.file.write_text(
            json.dumps({"port": self._sock.getsockname()[1], "pid": os.getpid()}), "utf-8"
        )
        threading.Thread(target=self._serve, daemon=True, name="single-instance").start()
        return True

    def _serve(self) -> None:
        assert self._sock is not None
        while True:
            try:
                conn, _ = self._sock.accept()
            except OSError:
                return
            with conn:
                try:
                    data = conn.recv(8192).decode("utf-8").strip()
                    self.on_message(json.loads(data or "{}"))
                except (OSError, ValueError):
                    pass


# ------------------------------------------------------------------ Windows registry (HKCU only)


def _exe_command(extra: str = "") -> str:
    if getattr(sys, "frozen", False):
        return f'"{sys.executable}" {extra}'.strip()
    return f'"{sys.executable}" -m pact_agent.main {extra}'.strip()


def autostart_enabled() -> bool:
    if sys.platform != "win32":
        return False
    import winreg

    try:
        with winreg.OpenKey(
            winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Run"
        ) as k:
            winreg.QueryValueEx(k, AUTOSTART_VALUE)
            return True
    except OSError:
        return False


def set_autostart(on: bool) -> None:
    if sys.platform != "win32":
        return
    import winreg

    with winreg.OpenKey(
        winreg.HKEY_CURRENT_USER,
        r"Software\Microsoft\Windows\CurrentVersion\Run",
        0,
        winreg.KEY_SET_VALUE,
    ) as k:
        if on:
            winreg.SetValueEx(k, AUTOSTART_VALUE, 0, winreg.REG_SZ, _exe_command("--background"))
        else:
            try:
                winreg.DeleteValue(k, AUTOSTART_VALUE)
            except OSError:
                pass


def register_open_with() -> None:
    """Right-click "Open with The Infinite Screens Pact" for video files, under HKCU (no admin)."""
    if sys.platform != "win32" or not getattr(sys, "frozen", False):
        return
    import winreg

    command = _exe_command('--open "%1"')
    for ext in VIDEO_EXTS:
        key = rf"Software\Classes\SystemFileAssociations\{ext}\shell\ScreensPact"
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, key) as k:
            winreg.SetValueEx(k, "", 0, winreg.REG_SZ, f"Open with {APP_NAME}")
            winreg.SetValueEx(k, "Icon", 0, winreg.REG_SZ, sys.executable)
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, key + r"\command") as k:
            winreg.SetValueEx(k, "", 0, winreg.REG_SZ, command)


def pick_movie() -> str | None:
    """Native file picker (tkinter ships with Python). Runs on the calling thread."""
    import tkinter as tk
    from tkinter import filedialog

    root = tk.Tk()
    root.withdraw()
    root.attributes("-topmost", True)
    try:
        path = filedialog.askopenfilename(
            title="Open movie",
            filetypes=[("Movies", "*.mkv *.mp4 *.avi *.mov *.m4v *.webm"), ("All files", "*.*")],
        )
    finally:
        root.destroy()
    return path or None


# --------------------------------------------------------------------- other VLC windows


def _no_window() -> int:
    return subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0


def vlc_pids_in_tasklist(csv_text: str) -> list[int]:
    """PIDs from `tasklist /FO CSV /NH` output: "vlc.exe","1234",..."""
    pids = []
    for line in csv_text.splitlines():
        cells = [c.strip('"') for c in line.split('","')]
        if len(cells) > 1 and cells[0].lower() == "vlc.exe" and cells[1].isdigit():
            pids.append(int(cells[1]))
    return pids


def other_vlc_pids(exclude: set[int] | None = None) -> list[int]:
    """VLC processes the agent did not start (Windows only; [] elsewhere or on error)."""
    if sys.platform != "win32":
        return []
    try:
        out = subprocess.run(
            ["tasklist", "/FI", "IMAGENAME eq vlc.exe", "/FO", "CSV", "/NH"],
            capture_output=True,
            text=True,
            timeout=5,
            creationflags=_no_window(),
        ).stdout
    except (OSError, subprocess.SubprocessError):
        return []
    return [p for p in vlc_pids_in_tasklist(out) if p not in (exclude or set())]


def close_vlc_pids(pids: list[int]) -> None:
    """Ask each VLC to close, like clicking its X (no /F), so it can tidy up."""
    for pid in pids:
        try:
            subprocess.run(
                ["taskkill", "/PID", str(pid)],
                capture_output=True,
                timeout=5,
                creationflags=_no_window(),
            )
        except (OSError, subprocess.SubprocessError):
            pass


def ask_yes_no(title: str, message: str) -> bool:
    """Native yes/no box (tkinter). Runs on the calling thread."""
    import tkinter as tk
    from tkinter import messagebox

    root = tk.Tk()
    root.withdraw()
    root.attributes("-topmost", True)
    try:
        return bool(messagebox.askyesno(title, message, parent=root))
    finally:
        root.destroy()


# ------------------------------------------------------------------ display scaling


def enable_dpi_awareness() -> str:
    """Render the tray menu and dialogs crisply at any display scaling (125 %, 150 %, 4K).

    Without this Windows bitmap-stretches the file picker and message boxes on
    scaled displays, which makes them blurry. Returns the mode that took effect.
    """
    if sys.platform != "win32":
        return "n/a"
    import ctypes

    try:
        # Per-monitor v2: crisp when dragged between monitors with different scaling.
        if ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4)):
            return "per-monitor-v2"
    except (AttributeError, OSError):
        pass
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)  # per-monitor (Windows 8.1+)
        return "per-monitor"
    except (AttributeError, OSError):
        pass
    try:
        ctypes.windll.user32.SetProcessDPIAware()  # system-wide (Vista+)
        return "system"
    except (AttributeError, OSError):
        return "unaware"


def dpi_awareness() -> str:
    """The DPI awareness Windows applied to this thread, for the self-test."""
    if sys.platform != "win32":
        return "n/a"
    import ctypes

    user32 = ctypes.windll.user32
    user32.GetThreadDpiAwarenessContext.restype = ctypes.c_void_p
    user32.GetAwarenessFromDpiAwarenessContext.argtypes = [ctypes.c_void_p]
    level = user32.GetAwarenessFromDpiAwarenessContext(user32.GetThreadDpiAwarenessContext())
    return {0: "unaware", 1: "system", 2: "per-monitor"}.get(level, str(level))
