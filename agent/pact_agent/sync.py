"""Command scheduler, room timeline and auto-correct.

Every command carries a future server time (executeAt). Each agent prepares at
once (pre-seek while paused), waits for executeAt on its own estimate of server
time, then acts, so network lag never shows on screen. No laptop leads: both
correct themselves toward the room timeline derived from the latest command.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

from pact_agent.clock import ServerClock
from pact_agent.deck import Deck
from pact_agent.protocol import (
    AUTO_CORRECT_HARD_RESYNC_MS,
    AUTO_CORRECT_SETTLE_MS,
    CATCH_UP_RATE,
    DEFAULT_SETTINGS,
    HARD_RESYNC_LEAD_MS,
    LATE_TOLERANCE_MS,
    POST_COMMAND_QUIET_MS,
    SLOW_DOWN_RATE,
)

log = logging.getLogger(__name__)

POSITIONAL = {"play", "pause", "seek", "nudge"}
# Spin for the last few ms: asyncio.sleep on Windows has ~15 ms granularity.
SPIN_S = 0.025
# A rejoining agent adopts an old paused timeline only if it is this recent.
REJOIN_PAUSED_MAX_AGE_MS = 20 * 60_000
REJOIN_PLAYING_MAX_AGE_MS = 6 * 3600_000


# --------------------------------------------------------------------------- pure logic


@dataclass(frozen=True)
class Timeline:
    position_ms: float
    anchor_at: float
    playing: bool
    rate: float = 1.0

    def expected(self, server_now: float) -> float:
        if not self.playing:
            return self.position_ms
        return self.position_ms + max(0.0, server_now - self.anchor_at) * self.rate


def apply_command(prev: Timeline | None, cmd: dict[str, Any]) -> Timeline | None:
    """Mirror of applyCommandToTimeline in packages/protocol/src/timing.ts."""
    t = cmd.get("type")
    if t == "play":
        return Timeline(float(cmd["positionMs"]), float(cmd["executeAt"]), True)
    if t == "pause":
        return Timeline(float(cmd["positionMs"]), float(cmd["executeAt"]), False)
    if t in ("seek", "nudge"):
        return Timeline(
            float(cmd["positionMs"]), float(cmd["executeAt"]), prev.playing if prev else False
        )
    return prev


@dataclass(frozen=True)
class Plan:
    """What to do with a positional command."""

    mode: str  # "scheduled" | "late" | "resync"
    wait_ms: float  # until executeAt (0 when late)
    lateness_ms: float  # > 0 when late


def plan_command(cmd: dict[str, Any], server_now: float) -> Plan:
    delta = float(cmd["executeAt"]) - server_now
    if delta >= 0:
        return Plan("scheduled", delta, 0.0)
    late = -delta
    if late <= LATE_TOLERANCE_MS:
        return Plan("late", 0.0, late)
    return Plan("resync", 0.0, late)


def target_position(cmd: dict[str, Any], user_offset_ms: float, plan: Plan) -> float:
    """Where this laptop's VLC should land.

    Room position + personal offset, plus the lateness for a late play.
    """
    target = float(cmd["positionMs"]) + user_offset_ms
    if plan.mode == "late" and cmd.get("type") == "play":
        target += plan.lateness_ms
    return max(0.0, target)


@dataclass(frozen=True)
class Correction:
    action: str  # "none" | "rate" | "resync"
    rate: float = 1.0


def autocorrect_decision(drift_ms: float, current_rate: float, tolerance_ms: float) -> Correction:
    """drift_ms > 0 means this laptop is ahead of the room timeline.

    under tolerance: nothing (but a running nudge continues until within 100 ms);
    tolerance..3 s: 1.05 if behind, 0.95 if ahead; over 3 s: hard re-sync.
    """
    mag = abs(drift_ms)
    nudging = abs(current_rate - 1.0) > 1e-3
    if mag > AUTO_CORRECT_HARD_RESYNC_MS:
        return Correction("resync")
    if nudging:
        if mag <= AUTO_CORRECT_SETTLE_MS:
            return Correction("rate", 1.0)
        want = SLOW_DOWN_RATE if drift_ms > 0 else CATCH_UP_RATE
        if abs(want - current_rate) > 1e-3:
            return Correction("rate", want)  # overshot: steer the other way
        return Correction("none")
    if mag < tolerance_ms:
        return Correction("none")
    return Correction("rate", SLOW_DOWN_RATE if drift_ms > 0 else CATCH_UP_RATE)


def rejoin_allowed(timeline: Timeline, server_now: float, duration_ms: float) -> bool:
    age = server_now - timeline.anchor_at
    if timeline.playing:
        return age <= REJOIN_PLAYING_MAX_AGE_MS and (
            duration_ms <= 0 or timeline.expected(server_now) < duration_ms
        )
    return age <= REJOIN_PAUSED_MAX_AGE_MS and (
        duration_ms <= 0 or timeline.position_ms < duration_ms
    )


# --------------------------------------------------------------------------- engine

AckFn = Callable[[str, str, str | None, float], Awaitable[None]]


class SyncEngine:
    def __init__(
        self,
        uid: str,
        clock: ServerClock,
        deck: Callable[[], Deck | None],
        *,
        on_ack: AckFn,
        on_changed: Callable[[], Awaitable[None]],
        on_tracks: Callable[[], Awaitable[None]] | None = None,
    ) -> None:
        self.uid = uid
        self.clock = clock
        self._deck = deck
        self._on_ack = on_ack
        self._on_changed = on_changed
        self._on_tracks = on_tracks
        self.timeline: Timeline | None = None
        self.settings: dict[str, Any] = dict(DEFAULT_SETTINGS)
        self.user_offset_ms: float = 0.0
        self.last_id: str | None = None
        self._pending: asyncio.Task[None] | None = None
        self._busy = asyncio.Lock()
        self._quiet_until_mono = 0.0
        # True once this movie has followed the room (ran a command or rejoined).
        # Auto-correct never drags a freshly opened movie to an old session's timeline.
        self.engaged = False
        self._background: set[asyncio.Task[None]] = set()

    def _spawn(self, coro: Any) -> asyncio.Task[None]:
        task = asyncio.create_task(coro)
        self._background.add(task)
        task.add_done_callback(self._background.discard)
        return task

    def on_new_file(self) -> None:
        self.engaged = False

    # ---- inputs

    def set_settings(self, value: Any) -> None:
        merged = dict(DEFAULT_SETTINGS)
        if isinstance(value, dict):
            merged.update({k: v for k, v in value.items() if k in DEFAULT_SETTINGS})
        self.settings = merged

    def set_user_offset(self, value: Any) -> None:
        try:
            self.user_offset_ms = float(value or 0)
        except (TypeError, ValueError):
            self.user_offset_ms = 0.0

    def room_position(self) -> float | None:
        """This laptop's position in room terms (VLC position minus personal offset)."""
        d = self._deck()
        if not d or not d.loaded:
            return None
        pos = d.position_ms()
        return None if pos is None else max(0.0, pos - self.user_offset_ms)

    def _quiet(self, ms: float = POST_COMMAND_QUIET_MS) -> None:
        self._quiet_until_mono = self.clock.mono_ms() + ms

    async def on_command(self, cmd: Any, *, initial: bool = False) -> None:
        """Handle the latest /pact/command value from the stream."""
        if not isinstance(cmd, dict) or "id" not in cmd or "type" not in cmd:
            return
        if cmd["id"] == self.last_id:
            return
        self.last_id = cmd["id"]
        target = cmd.get("target")
        ctype = cmd["type"]

        if ctype in POSITIONAL:
            self.timeline = apply_command(self.timeline, cmd)
            # A newer command replaces any command still waiting.
            if self._pending and not self._pending.done():
                self._pending.cancel()
            if target and target != self.uid:
                return
            if initial and float(cmd["executeAt"]) < self.clock.now():
                # Coming back mid-movie: join the room timeline instead of replaying.
                self._pending = self._spawn(self._rejoin(cmd["id"]))
                return
            self._pending = self._spawn(self._run_positional(cmd))
            return

        if target and target != self.uid:
            return
        if initial and float(cmd["executeAt"]) < self.clock.now() - LATE_TOLERANCE_MS:
            return  # stale track / rate command from an earlier session
        # Track and rate commands apply on arrival: they need no frame accuracy,
        # and two sent back to back ("English for both") must not supersede each other.
        self._spawn(self._run_immediate(cmd))

    # ---- execution

    async def _sleep_until(self, server_ms: float) -> None:
        remaining = self.clock.seconds_until(server_ms)
        if remaining > SPIN_S:
            await self.clock.clock.sleep(remaining - SPIN_S)
        while self.clock.seconds_until(server_ms) > 0:
            await self.clock.clock.spin()

    async def _run_positional(self, cmd: dict[str, Any]) -> None:
        cid = cmd["id"]
        deck = self._deck()
        if not deck or not deck.loaded:
            await self._on_ack(cid, "failed", "No movie open", self.clock.now())
            return
        plan = plan_command(cmd, self.clock.now())
        if plan.mode == "resync":
            await self._hard_resync(cid)
            return
        target = target_position(cmd, self.user_offset_ms, plan)
        ctype = cmd["type"]
        try:
            async with self._busy:
                self._quiet(POST_COMMAND_QUIET_MS + plan.wait_ms)
                if ctype == "play":
                    if deck.playing and plan.mode == "scheduled":
                        await self._sleep_until(cmd["executeAt"])
                        await deck.seek_ms(target)
                    else:
                        # Pre-seek while paused, then resume exactly at executeAt.
                        if deck.playing:
                            await deck.pause()
                        await deck.seek_ms(target)
                        if plan.mode == "scheduled":
                            await self._sleep_until(cmd["executeAt"])
                        await deck.resume()
                    if abs(deck.rate - 1.0) > 1e-3:
                        await deck.set_rate(1.0)
                elif ctype == "pause":
                    if plan.mode == "scheduled":
                        await self._sleep_until(cmd["executeAt"])
                    await deck.pause()
                    await deck.seek_ms(target)  # both rest on the same frame
                    if abs(deck.rate - 1.0) > 1e-3:
                        await deck.set_rate(1.0)
                else:  # seek, nudge: keep play/pause state
                    if plan.mode == "scheduled":
                        await self._sleep_until(cmd["executeAt"])
                    await deck.seek_ms(target)
                at = self.clock.now()
                self._quiet()
                self.engaged = True
            await self._on_ack(cid, "done", None, at)
        except asyncio.CancelledError:
            log.info("Command %s superseded", cid)
            raise
        except Exception as e:
            log.warning("Command %s failed: %s", cid, e)
            await self._on_ack(cid, "failed", _short(e), self.clock.now())
        await self._on_changed()

    async def _run_immediate(self, cmd: dict[str, Any]) -> None:
        cid = cmd["id"]
        deck = self._deck()
        if not deck or not deck.loaded:
            await self._on_ack(cid, "failed", "No movie open", self.clock.now())
            return
        try:
            if cmd["type"] == "set_audio":
                await deck.set_audio(cmd["trackId"])
            elif cmd["type"] == "set_subtitle":
                await deck.set_subtitle(cmd["trackId"])
            elif cmd["type"] == "set_rate":
                await deck.set_rate(float(cmd["rate"]))
            await self._on_ack(cid, "done", None, self.clock.now())
            if self._on_tracks:
                await self._on_tracks()
        except Exception as e:
            await self._on_ack(cid, "failed", _short(e), self.clock.now())

    async def _rejoin(self, _reason: str) -> None:
        deck = self._deck()
        if not deck or not deck.loaded or not self.timeline:
            return
        if not rejoin_allowed(self.timeline, self.clock.now(), getattr(deck, "duration_ms", 0.0)):
            return
        await self._hard_resync(None)

    async def resync_if_fresh(self) -> None:
        """Called when a movie opens: join the room if a session is in progress."""
        await self._rejoin("open")

    async def _hard_resync(self, cid: str | None) -> None:
        deck = self._deck()
        tl = self.timeline
        if not deck or not deck.loaded or not tl:
            return
        try:
            async with self._busy:
                self._quiet(POST_COMMAND_QUIET_MS + HARD_RESYNC_LEAD_MS)
                if tl.playing:
                    resume_at = self.clock.now() + HARD_RESYNC_LEAD_MS
                    if deck.playing:
                        await deck.pause()
                    await deck.seek_ms(tl.expected(resume_at) + self.user_offset_ms)
                    if abs(deck.rate - 1.0) > 1e-3:
                        await deck.set_rate(1.0)
                    await self._sleep_until(resume_at)
                    await deck.resume()
                else:
                    if deck.playing:
                        await deck.pause()
                    await deck.seek_ms(tl.position_ms + self.user_offset_ms)
                self._quiet()
                self.engaged = True
            if cid:
                await self._on_ack(cid, "done", None, self.clock.now())
        except asyncio.CancelledError:
            raise
        except Exception as e:
            log.warning("Re-sync failed: %s", e)
            if cid:
                await self._on_ack(cid, "failed", _short(e), self.clock.now())
        await self._on_changed()

    # ---- auto-correct

    async def tick(self) -> None:
        """Run every ~500 ms: steer toward the room timeline."""
        deck = self._deck()
        tl = self.timeline
        if not deck or not deck.loaded or not tl or not self.engaged or self._busy.locked():
            return
        if self._pending and not self._pending.done():
            return
        if self.clock.mono_ms() < self._quiet_until_mono:
            return
        if not self.settings.get("autoCorrect", True):
            if abs(deck.rate - 1.0) > 1e-3:
                await deck.set_rate(1.0)
            return
        if tl.playing != deck.playing:
            # VLC was paused or resumed outside the app (or hit the end): rejoin the room.
            if tl.playing and tl.expected(self.clock.now()) >= getattr(deck, "duration_ms", 0) > 0:
                return
            await self._hard_resync(None)
            return
        if not deck.playing or not deck.confident:
            return
        pos = deck.position_ms()
        if pos is None:
            return
        drift = pos - (tl.expected(self.clock.now()) + self.user_offset_ms)
        decision = autocorrect_decision(drift, deck.rate, float(self.settings["driftToleranceMs"]))
        if decision.action == "resync":
            log.info("Drift %.0f ms: hard re-sync", drift)
            await self._hard_resync(None)
        elif decision.action == "rate" and abs(decision.rate - deck.rate) > 1e-3:
            log.info("Drift %.0f ms: rate %.2f", drift, decision.rate)
            await deck.set_rate(decision.rate)
            await self._on_changed()

    def drift_ms(self) -> float | None:
        deck = self._deck()
        tl = self.timeline
        if not deck or not tl or not deck.loaded:
            return None
        pos = deck.position_ms()
        if pos is None:
            return None
        return pos - (tl.expected(self.clock.now()) + self.user_offset_ms)


def _short(e: Exception) -> str:
    msg = str(e) or e.__class__.__name__
    return msg[:300]
