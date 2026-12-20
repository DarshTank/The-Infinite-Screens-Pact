"""Test doubles: a controllable clock and a fake deck that records what it was told."""

from __future__ import annotations

import asyncio

from pact_agent.clock import MonotonicClock, ServerClock


class FakeClock(MonotonicClock):
    def __init__(self, start: float = 1000.0) -> None:
        self.t = start

    def monotonic(self) -> float:
        return self.t

    async def sleep(self, seconds: float) -> None:
        self.t += max(0.0, seconds)
        await asyncio.sleep(0)

    async def spin(self) -> None:
        self.t += 0.001
        await asyncio.sleep(0)


def server_clock(offset_ms: float = 5_000_000.0) -> tuple[ServerClock, FakeClock]:
    fc = FakeClock()
    sc = ServerClock(fc)
    sc.offset_ms = offset_ms
    return sc, fc


class FakeDeck:
    """Plays back in fake time: position advances with the clock while playing."""

    def __init__(self, clock: FakeClock, *, duration_ms: float = 7_200_000.0) -> None:
        self.clock = clock
        self.duration_ms = duration_ms
        self.loaded = True
        self._playing = False
        self._rate = 1.0
        self._anchor_pos = 0.0
        self._anchor_t = clock.t
        self.log: list[tuple[str, float, object]] = []  # (action, mono seconds, arg)
        self.audio: int | str | None = None
        self.subtitle: int | str | None = None
        self.confident = True
        self.fail_with: Exception | None = None

    def _now_pos(self) -> float:
        if not self._playing:
            return self._anchor_pos
        return self._anchor_pos + (self.clock.t - self._anchor_t) * 1000.0 * self._rate

    def _rebase(self) -> None:
        self._anchor_pos = self._now_pos()
        self._anchor_t = self.clock.t

    @property
    def playing(self) -> bool:
        return self._playing

    @property
    def rate(self) -> float:
        return self._rate

    def position_ms(self) -> float | None:
        return self._now_pos()

    async def poll(self) -> None:
        pass

    def _check(self) -> None:
        if self.fail_with:
            raise self.fail_with

    async def pause(self) -> None:
        self._check()
        self._rebase()
        self._playing = False
        self.log.append(("pause", self.clock.t, None))

    async def resume(self) -> None:
        self._check()
        self._rebase()
        self._playing = True
        self.log.append(("resume", self.clock.t, None))

    async def seek_ms(self, ms: float) -> None:
        self._check()
        self._anchor_pos = ms
        self._anchor_t = self.clock.t
        self.log.append(("seek", self.clock.t, ms))

    async def set_rate(self, rate: float) -> None:
        self._rebase()
        self._rate = rate
        self.log.append(("rate", self.clock.t, rate))

    async def set_audio(self, track: int | str) -> None:
        self.audio = track
        self.log.append(("audio", self.clock.t, track))

    async def set_subtitle(self, track: int | str) -> None:
        self.subtitle = track
        self.log.append(("subtitle", self.clock.t, track))

    def actions(self) -> list[str]:
        return [a for a, _, _ in self.log]
