"""Find, launch and drive VLC through its local HTTP interface.

Verified against VLC 3.0.24 (Windows):
* Every launch flag below is accepted, alone and together.
* After launch, status.json briefly reports state "stopped" and length 0 while
  the file opens; wait for length > 0 before using it.
* `seek&val=<n>` takes whole seconds only: "30.5" is misparsed (it landed on
  5 s) and "45500ms" is rejected. A percentage with decimals is honoured to
  about one frame: "25.4321%" of a 120.021 s file landed on 30.519 s.
  So the agent calibrates the precise length once (a whole-second seek, then
  length = seconds / position) and from then on seeks by percentage, which
  gives sub-second targets (needed for personal offsets and re-syncs).
* `pl_forcepause` / `pl_forceresume` are idempotent.
* `rate&val=1.05` is applied (reported back as 1.050420…).

The interface binds to 127.0.0.1 only, with a random password per launch that
lives in memory and is never logged.
"""

from __future__ import annotations

import asyncio
import logging
import os
import secrets
import shutil
import socket
import subprocess
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx

log = logging.getLogger(__name__)

LAUNCH_FLAGS = [
    "--no-one-instance",
    "--no-input-fast-seek",
    "--start-paused",
    "--audio-language=en,eng,english",
    "--sub-language=en,eng,english",
    "--play-and-pause",
    "--no-qt-privacy-ask",
    "--no-video-title-show",
]


class VlcError(RuntimeError):
    pass


def find_vlc() -> str | None:
    """Locate the VLC executable for this platform, or None."""
    if sys.platform == "win32":
        candidates: list[str] = []
        try:
            import winreg

            for root in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
                for view in (winreg.KEY_WOW64_64KEY, winreg.KEY_WOW64_32KEY):
                    try:
                        with winreg.OpenKey(
                            root, r"SOFTWARE\VideoLAN\VLC", 0, winreg.KEY_READ | view
                        ) as k:
                            install_dir, _ = winreg.QueryValueEx(k, "InstallDir")
                            candidates.append(os.path.join(install_dir, "vlc.exe"))
                    except OSError:
                        pass
        except ImportError:  # pragma: no cover
            pass
        for env in ("ProgramFiles", "ProgramFiles(x86)", "ProgramW6432"):
            base = os.environ.get(env)
            if base:
                candidates.append(os.path.join(base, "VideoLAN", "VLC", "vlc.exe"))
        override = os.environ.get("PACT_VLC_PATH")
        if override:
            candidates.insert(0, override)
        for c in candidates:
            if os.path.isfile(c):
                return c
        return shutil.which("vlc")
    if sys.platform == "darwin":
        mac = "/Applications/VLC.app/Contents/MacOS/VLC"
        return mac if os.path.isfile(mac) else shutil.which("vlc")
    return shutil.which("vlc")


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


@dataclass
class VlcStatus:
    state: str  # "playing" | "paused" | "stopped"
    time_s: int
    length_s: int
    position: float
    rate: float
    category: dict[str, Any] = field(default_factory=dict)

    @property
    def playing(self) -> bool:
        return self.state == "playing"

    @property
    def loaded(self) -> bool:
        return self.length_s > 0 and self.state in ("playing", "paused")

    @classmethod
    def parse(cls, data: dict[str, Any]) -> VlcStatus:
        return cls(
            state=str(data.get("state", "stopped")),
            time_s=int(data.get("time") or 0),
            length_s=int(data.get("length") or 0),
            position=float(data.get("position") or 0.0),
            rate=float(data.get("rate") or 1.0),
            category=(data.get("information") or {}).get("category") or {},
        )


class VlcPlayer:
    """One VLC process launched by the agent, plus its HTTP client."""

    def __init__(self, exe: str, file_path: str, *, extra_flags: list[str] | None = None) -> None:
        self.exe = exe
        self.file_path = file_path
        self.port = free_port()
        self._password = secrets.token_urlsafe(24)
        self.proc: subprocess.Popen[bytes] | None = None
        self.extra_flags = extra_flags or []
        self._client = httpx.AsyncClient(
            base_url=f"http://127.0.0.1:{self.port}",
            auth=("", self._password),
            timeout=httpx.Timeout(2.0, connect=1.0),
        )
        # Precise media length in ms, calibrated from a whole-second seek.
        self.length_ms_precise: float | None = None

    def launch(self) -> None:
        args = [
            self.exe,
            *LAUNCH_FLAGS,
            "--extraintf=http",
            "--http-host=127.0.0.1",
            f"--http-port={self.port}",
            f"--http-password={self._password}",
            *self.extra_flags,
            self.file_path,
        ]
        flags = 0
        if sys.platform == "win32":
            flags = subprocess.CREATE_NO_WINDOW  # no console window; VLC's own window still shows
        log.info("Launching VLC on 127.0.0.1:%s for %s", self.port, Path(self.file_path).name)
        self.proc = subprocess.Popen(
            args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=flags
        )

    @property
    def running(self) -> bool:
        return self.proc is not None and self.proc.poll() is None

    async def close(self) -> None:
        await self._client.aclose()
        if self.running and self.proc:
            self.proc.terminate()

    async def _request(self, **params: str) -> VlcStatus:
        try:
            r = await self._client.get("/requests/status.json", params=params or None)
        except httpx.HTTPError as e:
            raise VlcError("VLC did not respond") from e
        if r.status_code == 401:
            raise VlcError("VLC refused the agent's password")
        if r.status_code != 200:
            raise VlcError(f"VLC answered HTTP {r.status_code}")
        try:
            return VlcStatus.parse(r.json())
        except ValueError as e:
            raise VlcError("VLC sent an unreadable status") from e

    async def status(self) -> VlcStatus:
        return await self._request()

    async def command(self, command: str, val: str | None = None) -> VlcStatus:
        params = {"command": command}
        if val is not None:
            params["val"] = val
        return await self._request(**params)

    async def pause(self) -> VlcStatus:
        return await self.command("pl_forcepause")

    async def resume(self) -> VlcStatus:
        return await self.command("pl_forceresume")

    async def set_rate(self, rate: float) -> VlcStatus:
        return await self.command("rate", f"{rate:.4f}")

    async def set_audio(self, track_id: int) -> VlcStatus:
        return await self.command("audio_track", str(track_id))

    async def set_subtitle(self, track_id: int) -> VlcStatus:
        return await self.command("subtitle_track", str(track_id))

    async def seek_ms(self, ms: float) -> VlcStatus:
        """Seek to `ms`. Sub-second via percentage once the precise length is known."""
        ms = max(0.0, ms)
        if self.length_ms_precise:
            pct = min(99.9999, ms / self.length_ms_precise * 100.0)
            return await self.command("seek", f"{pct:.5f}%")
        return await self.command("seek", str(round(ms / 1000)))

    async def calibrate_length(self, at_seconds: int | None = None) -> float | None:
        """Seek to a whole second and derive the precise length from `position`."""
        st = await self.status()
        if st.length_s <= 0:
            return None
        s = at_seconds if at_seconds is not None else max(1, min(st.length_s - 1, st.time_s or 1))
        await self.command("seek", str(s))
        # The seek's own response can still carry the old position.
        await asyncio.sleep(0.4)
        st = await self.status()
        if st.position > 0:
            precise = s * 1000.0 / st.position
            # Sanity: within a second of the integer length.
            if abs(precise - st.length_s * 1000.0) <= 1000.0:
                self.length_ms_precise = precise
        return self.length_ms_precise

    def position_ms(self, st: VlcStatus) -> float:
        """Best position reading from one status: position times precise length."""
        length = self.length_ms_precise or st.length_s * 1000.0
        if st.position > 0 and length > 0:
            return st.position * length
        return st.time_s * 1000.0
