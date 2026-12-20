"""The projector agent: a tray app with no main window.

Threads: pystray owns the main thread (Windows needs it there); the agent's
asyncio loop runs in a background thread with one task each for the command
stream, settings stream, VLC polling, heartbeat, presence, clock sync, token
refresh and auto-correct.
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import os
import sys
import threading
import webbrowser
from collections.abc import Coroutine
from pathlib import Path
from typing import Any

from pact_agent import __version__
from pact_agent.auth import AuthError, LinkServer, NotLinked, TokenManager, TokenStore
from pact_agent.clock import ServerClock
from pact_agent.config import APP_NAME, Config, load_config
from pact_agent.deck import VlcDeck
from pact_agent.filehash import fingerprint
from pact_agent.protocol import (
    AGENT_PRESENCE_INTERVAL_MS,
    CLOCK_SYNC_INTERVAL_MS,
    CLOCK_SYNC_SAMPLES,
    SERVER_TIMESTAMP,
    path,
)
from pact_agent.rtdb import Rtdb
from pact_agent.sync import SyncEngine
from pact_agent.system import (
    SingleInstance,
    ask_yes_no,
    autostart_enabled,
    close_vlc_pids,
    device_id,
    dpi_awareness,
    enable_dpi_awareness,
    log_dir,
    open_path,
    other_vlc_pids,
    pick_movie,
    register_open_with,
    set_autostart,
    setup_logging,
)
from pact_agent.vlc import VlcError, VlcPlayer, find_vlc

log = logging.getLogger("pact_agent")

POLL_PLAYING_S = 0.1
POLL_PAUSED_S = 0.5
TICK_S = 0.5


class Agent:
    def __init__(self, cfg: Config) -> None:
        self.cfg = cfg
        self.store = TokenStore()
        self.tokens = TokenManager(cfg, self.store)
        self.rtdb = Rtdb(cfg.db, self.tokens.id_token)
        self.clock = ServerClock()
        self.device = device_id()
        self.loop: asyncio.AbstractEventLoop | None = None
        self.uid: str | None = None
        self.deck: VlcDeck | None = None
        self.engine: SyncEngine | None = None
        self.status = "Starting…"
        self.state = "waiting"  # tray dot: ok | waiting | error
        self.on_status_change = lambda: None
        self.notify = lambda msg: None
        self._last_beat: tuple[bool, int] | None = None
        self._tasks: list[asyncio.Task[Any]] = []
        self._streams: list[asyncio.Task[Any]] = []
        self._connected_at: Any = SERVER_TIMESTAMP
        self._opener: asyncio.Task[Any] | None = None
        self.ready = asyncio.Event()  # set once linked and streaming

    # ------------------------------------------------------------------ helpers

    def set_status(self, text: str, state: str | None = None) -> None:
        self.status = text
        if state:
            self.state = state
        self.on_status_change()

    def submit(self, coro: Coroutine[Any, Any, Any]) -> None:
        """Run a coroutine on the agent loop from another thread (the tray)."""
        if self.loop:
            asyncio.run_coroutine_threadsafe(coro, self.loop)

    def status_line(self) -> str:
        parts = [self.status]
        if self.engine and self.deck and self.deck.loaded:
            d = self.engine.drift_ms()
            if d is not None and self.engine.timeline:
                parts.append(f"gap {abs(d) / 1000:.1f} s")
        return " · ".join(parts)

    async def _offer_to_close_other_vlc(self) -> None:
        """A VLC the agent did not start would play alongside the synced one; ask first."""
        others = await asyncio.to_thread(other_vlc_pids)
        if not others:
            return
        close = await asyncio.to_thread(
            ask_yes_no,
            "The Infinite Screens Pact",
            "Another VLC window is open. Close it so only the synced copy plays?\n\n"
            "Choose No to keep it open; the movie will still sync.",
        )
        if close:
            log.info("Closing %d other VLC window(s) at the user's request", len(others))
            await asyncio.to_thread(close_vlc_pids, others)
            await asyncio.sleep(1.0)

    def account_line(self) -> str:
        email = self.tokens.email
        return f"Signed in as {email}" if email else "Not linked"

    # ------------------------------------------------------------------ lifecycle

    async def run(self) -> None:
        self.loop = asyncio.get_running_loop()
        while True:
            try:
                await self.tokens.id_token()
                break
            except NotLinked:
                self.set_status("Not linked: finish in your browser", "waiting")
                if not await self.link():
                    self.set_status("Not linked. Use Relink account.", "error")
                    await asyncio.sleep(3600)
            except (AuthError, OSError) as e:
                self.set_status(f"Offline: {e}", "error")
                await asyncio.sleep(10)
        self.uid = self.tokens.uid
        assert self.uid
        self.engine = SyncEngine(
            self.uid,
            self.clock,
            lambda: self.deck,
            on_ack=self.write_ack,
            on_changed=self.heartbeat_now,
            on_tracks=self.publish_tracks,
        )
        await self.sync_clock()
        await self.init_agent_record()
        self.set_status("Linked · no movie open", "ok")
        self._tasks = [
            asyncio.create_task(self.presence_loop(), name="presence"),
            asyncio.create_task(self.poll_loop(), name="poll"),
            asyncio.create_task(self.heartbeat_loop(), name="heartbeat"),
            asyncio.create_task(self.tick_loop(), name="tick"),
            asyncio.create_task(self.clock_loop(), name="clock"),
            asyncio.create_task(self.token_loop(), name="token"),
            asyncio.create_task(self.sleep_watch(), name="sleep"),
        ]
        self.start_streams()
        self.ready.set()
        await asyncio.gather(*self._tasks)

    def start_streams(self) -> None:
        for t in self._streams:
            t.cancel()
        assert self.engine and self.uid
        engine = self.engine
        initial = {"command": True}

        async def on_command(value: Any) -> None:
            first = initial["command"]
            initial["command"] = False
            await engine.on_command(value, initial=first)

        async def command_connected() -> None:
            initial["command"] = True

        async def on_settings(value: Any) -> None:
            engine.set_settings(value)

        async def on_offset(value: Any) -> None:
            engine.set_user_offset(value)

        self._streams = [
            asyncio.create_task(
                self.rtdb.listen(path("command"), on_command, on_connect=command_connected)
            ),
            asyncio.create_task(self.rtdb.listen(path("settings"), on_settings)),
            asyncio.create_task(
                self.rtdb.listen(path("agents", self.uid, "userOffsetMs"), on_offset)
            ),
        ]

    async def link(self) -> bool:
        server = LinkServer(self.cfg, self.store)
        server.start()
        server.open_browser()
        self.notify("Finish linking in your browser.")
        ok = await server.wait()
        if ok:
            self.notify("Linked. The projector is ready.")
        return ok

    async def relink(self) -> None:
        self.store.clear()
        if await self.link():
            await self.tokens.id_token(force=True)
            if self.uid and self.tokens.uid != self.uid:
                self.notify("Linked to a different account. Restart the agent.")
            self.start_streams()

    async def quit(self) -> None:
        try:
            if self.uid:
                await self.rtdb.delete(path("presence", self.uid, self.device))
                await self.clear_playback()
        except Exception:
            pass
        if self.deck:
            await self.deck.player.close()

    # ------------------------------------------------------------------ clock & tokens

    async def _server_ts(self) -> float:
        assert self.uid
        result = await self.rtdb.put(path("clock", self.uid), SERVER_TIMESTAMP)
        if isinstance(result, (int, float)):
            return float(result)
        return float(await self.rtdb.get(path("clock", self.uid)))

    async def sync_clock(self) -> None:
        try:
            offset = await self.clock.sync(self._server_ts, CLOCK_SYNC_SAMPLES)
            log.info("Clock offset %.0f ms (rtt %.0f ms)", offset, self.clock.last_rtt_ms or -1)
        except Exception as e:
            log.warning("Clock sync failed: %s", e)

    async def clock_loop(self) -> None:
        while True:
            await asyncio.sleep(CLOCK_SYNC_INTERVAL_MS / 1000)
            await self.sync_clock()

    async def token_loop(self) -> None:
        while True:
            await asyncio.sleep(max(30.0, self.tokens.seconds_until_refresh()))
            try:
                await self.tokens.id_token(force=True)
            except NotLinked:
                self.set_status("Link revoked. Use Relink account.", "error")
            except Exception as e:
                log.warning("Token refresh failed: %s", e)
                await asyncio.sleep(30)

    async def sleep_watch(self) -> None:
        """After sleep/resume: re-run clock sync and reconnect the streams."""
        last = self.clock.mono_ms()
        while True:
            await asyncio.sleep(5)
            now = self.clock.mono_ms()
            if now - last > 20_000:
                log.info("Resumed after %.0f s; resyncing", (now - last) / 1000)
                await self.sync_clock()
                self.start_streams()
            last = now

    # ------------------------------------------------------------------ database writes

    async def init_agent_record(self) -> None:
        assert self.uid
        existing = await self.rtdb.get(path("agents", self.uid))
        record = {"version": __version__, "vlcRunning": False, "file": None, "tracks": None}
        if isinstance(existing, dict) and "userOffsetMs" in existing:
            assert self.engine
            self.engine.set_user_offset(existing["userOffsetMs"])
            await self.rtdb.patch(path("agents", self.uid), record)
        else:
            await self.rtdb.put(path("agents", self.uid), {**record, "userOffsetMs": 0})
        await self.rtdb.delete(path("state", self.uid))

    async def presence_loop(self) -> None:
        assert self.uid
        first = True
        while True:
            try:
                await self.rtdb.put(
                    path("presence", self.uid, self.device),
                    {
                        "kind": "agent",
                        "platform": sys.platform[:64],
                        "connectedAt": self._connected_at,
                        "lastSeen": SERVER_TIMESTAMP,
                    },
                )
                if first:
                    self._connected_at = (
                        self.clock.now()
                    )  # keep connectedAt stable after the first write
                    first = False
                if self.state == "error" and self.status.startswith("Offline"):
                    self.set_status("Linked", "ok")
            except Exception as e:
                self.set_status(f"Offline: {e}", "error")
            await asyncio.sleep(AGENT_PRESENCE_INTERVAL_MS / 1000)

    async def write_ack(self, command_id: str, status: str, error: str | None, at: float) -> None:
        assert self.uid
        body: dict[str, Any] = {"commandId": command_id, "status": status, "at": round(at)}
        if error:
            body["error"] = error[:300]
        try:
            await self.rtdb.put(path("acks", self.uid), body)
        except Exception as e:
            log.warning("Ack failed: %s", e)

    async def heartbeat_now(self) -> None:
        assert self.uid and self.engine
        deck = self.deck
        if not deck or not deck.loaded:
            return
        pos = self.engine.room_position()
        if pos is None:
            return
        body = {
            "positionMs": round(pos),
            "playing": deck.playing,
            "rate": round(deck.rate, 4),
            "reportedAt": round(self.clock.now()),
        }
        self._last_beat = (deck.playing, round(pos / 500))
        try:
            await self.rtdb.put(path("state", self.uid), body)
        except Exception as e:
            log.warning("Heartbeat failed: %s", e)

    async def heartbeat_loop(self) -> None:
        """Every heartbeatMs while playing; on change while paused."""
        elapsed = 0.0
        while True:
            await asyncio.sleep(0.25)
            elapsed += 0.25
            deck, engine = self.deck, self.engine
            if not deck or not deck.loaded or not engine:
                continue
            every = float(engine.settings.get("heartbeatMs", 2000)) / 1000
            if deck.playing:
                if elapsed >= every:
                    elapsed = 0.0
                    await self.heartbeat_now()
            else:
                pos = engine.room_position()
                key = (False, round((pos or 0) / 500))
                if key != self._last_beat:
                    elapsed = 0.0
                    await self.heartbeat_now()

    async def publish_tracks(self) -> None:
        assert self.uid
        if self.deck:
            await self.rtdb.put(path("agents", self.uid, "tracks"), self.deck.tracks.as_dict())

    async def clear_playback(self) -> None:
        assert self.uid
        await self.rtdb.patch(
            path("agents", self.uid), {"vlcRunning": False, "file": None, "tracks": None}
        )
        await self.rtdb.delete(path("state", self.uid))

    # ------------------------------------------------------------------ VLC

    async def open_movie(self, file_path: str) -> None:
        if not self.uid or not self.engine:
            self.notify("Still connecting; try again in a moment.")
            return
        exe = find_vlc()
        if not exe:
            self.set_status("VLC not found", "error")
            self.notify("VLC is not installed. Get it free from videolan.org, then try again.")
            webbrowser.open("https://www.videolan.org/vlc/")
            return
        if self.deck:
            await self.deck.player.close()
            self.deck = None
        await self._offer_to_close_other_vlc()
        player = VlcPlayer(exe, file_path)
        try:
            player.launch()
        except OSError as e:
            self.set_status("VLC failed to start", "error")
            self.notify(f"VLC failed to start: {e}")
            return
        deck = VlcDeck(player, self.clock.mono_ms)
        self.set_status("Loading the reel…", "waiting")
        for _ in range(100):  # up to ~20 s for the file to open
            await asyncio.sleep(0.2)
            try:
                await deck.poll()
                if deck.loaded:
                    break
            except VlcError:
                continue
        if not deck.loaded:
            self.set_status("VLC could not open the file", "error")
            await player.close()
            return
        try:
            await player.pause()
            await player.calibrate_length(at_seconds=1)
            await player.seek_ms(0)
            await deck.poll()
            await deck.apply_english()
        except VlcError as e:
            log.warning("Setup after load failed: %s", e)
        self.deck = deck
        self.engine.on_new_file()
        await self.rtdb.patch(
            path("agents", self.uid),
            {
                "vlcRunning": True,
                "file": {
                    "name": deck.file_name[:512],
                    "sizeBytes": (await asyncio.to_thread(os.stat, file_path)).st_size,
                    "durationMs": round(deck.duration_ms),
                },
                "tracks": deck.tracks.as_dict(),
            },
        )
        self.set_status(f"Ready · {deck.file_name}", "ok")
        if deck.tracks.note:
            self.notify(deck.tracks.note)
        task = asyncio.create_task(self._fingerprint(file_path, deck))
        self._tasks.append(task)
        await self.heartbeat_now()
        await self.engine.resync_if_fresh()

    async def _fingerprint(self, file_path: str, deck: VlcDeck) -> None:
        try:
            fp = await asyncio.to_thread(fingerprint, file_path, deck.duration_ms)
            if self.deck is deck and self.uid:
                await self.rtdb.put(path("agents", self.uid, "file", "fingerprint"), fp)
        except Exception as e:
            log.warning("Fingerprint failed: %s", e)

    async def poll_loop(self) -> None:
        failures = 0
        while True:
            deck = self.deck
            if not deck:
                await asyncio.sleep(0.5)
                continue
            if not deck.player.running:
                log.info("VLC closed")
                self.deck = None
                self.set_status("VLC closed", "waiting")
                try:
                    await self.clear_playback()
                except Exception:
                    pass
                continue
            try:
                await deck.poll()
                failures = 0
            except VlcError:
                failures += 1
                if failures == 10:
                    self.set_status("VLC is not answering", "error")
            await asyncio.sleep(POLL_PLAYING_S if deck.playing else POLL_PAUSED_S)

    async def tick_loop(self) -> None:
        while True:
            await asyncio.sleep(TICK_S)
            if self.engine:
                try:
                    await self.engine.tick()
                except VlcError as e:
                    log.warning("Auto-correct skipped: %s", e)
            self.on_status_change()


# ---------------------------------------------------------------------- tray


def run_tray(agent: Agent, instance: SingleInstance) -> None:
    import pystray

    from pact_agent.icon import draw_icon

    def status_text(_item: Any) -> str:
        return agent.status_line()[:120]

    def open_movie(_icon: Any = None, _item: Any = None) -> None:
        def pick() -> None:
            chosen = pick_movie()
            if chosen:
                agent.submit(agent.open_movie(chosen))

        threading.Thread(target=pick, daemon=True).start()

    def toggle_autostart(_icon: Any, _item: Any) -> None:
        set_autostart(not autostart_enabled())

    def quit_app(icon: Any, _item: Any) -> None:
        if agent.loop:
            fut = asyncio.run_coroutine_threadsafe(agent.quit(), agent.loop)
            try:
                fut.result(timeout=5)
            except Exception:
                pass
        icon.stop()

    menu = pystray.Menu(
        pystray.MenuItem(status_text, None, enabled=False),
        pystray.MenuItem(lambda _item: agent.account_line(), None, enabled=False),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Open movie…", open_movie, default=True),
        pystray.MenuItem(
            "Open controller", lambda: webbrowser.open(agent.cfg.controller_url + "/booth")
        ),
        pystray.MenuItem(
            "Start with my computer", toggle_autostart, checked=lambda _i: autostart_enabled()
        ),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Relink account", lambda: agent.submit(agent.relink())),
        pystray.MenuItem("Open logs", lambda: open_path(log_dir())),
        pystray.MenuItem("Quit", quit_app),
    )
    icon = pystray.Icon("screens-pact", draw_icon(64, "waiting"), APP_NAME, menu)
    last_state = {"s": ""}

    def refresh() -> None:
        if agent.state != last_state["s"]:
            last_state["s"] = agent.state
            icon.icon = draw_icon(64, agent.state)
        icon.title = f"{APP_NAME}\n{agent.status_line()}"[:127]
        try:
            icon.update_menu()
        except Exception:
            pass

    def notify(msg: str) -> None:
        try:
            icon.notify(msg, APP_NAME)
        except Exception:
            log.info("Notification: %s", msg)

    agent.on_status_change = refresh
    agent.notify = notify

    def on_message(msg: dict) -> None:
        if msg.get("open"):
            agent.submit(agent.open_movie(str(msg["open"])))
        else:
            notify("The projector agent is already running here, in the system tray.")

    instance.on_message = on_message
    icon.run()


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="pact-agent")
    parser.add_argument("--open", help="open this movie in VLC")
    parser.add_argument("--background", action="store_true", help="started with the computer")
    parser.add_argument("--version", action="version", version=__version__)
    parser.add_argument("--self-test", metavar="REPORT", help="check the build, write REPORT, exit")
    args = parser.parse_args(argv)
    # Before any window, menu or dialog exists, or Windows locks in blurry scaling.
    enable_dpi_awareness()

    if args.self_test:
        sys.exit(self_test(args.self_test))

    instance = SingleInstance(on_message=lambda _m: None)
    if not instance.claim():
        instance.forward({"open": args.open} if args.open else {"show": True})
        return

    log_path = setup_logging()
    log.info("Agent %s starting; logs at %s", __version__, log_path)
    try:
        cfg = load_config()
    except RuntimeError as e:
        log.error("%s", e)
        _fatal(str(e))
        return
    register_open_with()
    agent = Agent(cfg)

    def run_loop() -> None:
        async def go() -> None:
            if args.open:

                async def open_when_ready() -> None:
                    await agent.ready.wait()
                    await agent.open_movie(args.open)

                opener = asyncio.create_task(open_when_ready())
                agent._opener = opener  # keep a reference
            await agent.run()

        try:
            asyncio.run(go())
        except Exception:
            log.exception("Agent loop crashed")
            agent.set_status("Crashed: see Open logs", "error")

    threading.Thread(target=run_loop, daemon=True, name="agent-loop").start()
    run_tray(agent, instance)


def self_test(report: str) -> int:
    """Check what a frozen build needs at runtime: config, keychain, tray, tkinter, icon."""
    import json

    results: dict[str, str] = {}

    def check(name: str, fn: Any) -> None:
        try:
            out = fn()
            results[name] = f"ok {out}" if out else "ok"
        except Exception as e:
            results[name] = f"FAIL {e.__class__.__name__}: {e}"

    check("config", lambda: load_config().project_id)
    check("keyring", lambda: type(__import__("keyring").get_keyring()).__name__)
    check("pystray", lambda: __import__("pystray").Icon.__module__)
    check("tkinter", lambda: __import__("tkinter").TkVersion)
    check("dpi", dpi_awareness)
    check("dialogs", lambda: __import__("tkinter.messagebox", fromlist=["x"]).askyesno.__name__)
    check("icon", lambda: __import__("pact_agent.icon", fromlist=["x"]).draw_icon(32).size)
    check("vlc", lambda: find_vlc() or "not installed")
    Path(report).write_text(json.dumps({"version": __version__, **results}, indent=2), "utf-8")
    return 1 if any(v.startswith("FAIL") for v in results.values()) else 0


def _fatal(message: str) -> None:
    if sys.platform == "win32":
        import ctypes

        ctypes.windll.user32.MessageBoxW(None, message, APP_NAME, 0x10)  # type: ignore[attr-defined]
    else:
        print(message, file=sys.stderr)


if __name__ == "__main__":
    main()
