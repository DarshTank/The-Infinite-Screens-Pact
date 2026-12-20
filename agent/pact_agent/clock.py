"""Server clock: an estimate of Firebase server time, kept on the monotonic clock.

The agent cannot read .info/serverTimeOffset over REST, so it estimates the
offset itself: PUT {".sv": "timestamp"} several times, keep the sample with the
shortest round trip, and take offset = serverTs - (t0 + t1) / 2.

The offset is held against time.monotonic(), so wall-clock jumps (NTP, sleep)
never move scheduled commands; it is re-estimated every 10 minutes and after
every reconnect or resume from sleep.
"""

from __future__ import annotations

import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass


class MonotonicClock:
    """Injectable time source (tests replace it)."""

    def monotonic(self) -> float:
        return time.monotonic()

    async def sleep(self, seconds: float) -> None:
        import asyncio

        await asyncio.sleep(max(0.0, seconds))

    async def spin(self) -> None:
        """One iteration of the final busy-wait before a deadline."""
        import asyncio

        await asyncio.sleep(0)


@dataclass
class ClockSample:
    t0_ms: float  # monotonic ms at send
    t1_ms: float  # monotonic ms at receive
    server_ms: float

    @property
    def rtt(self) -> float:
        return self.t1_ms - self.t0_ms

    @property
    def offset(self) -> float:
        return self.server_ms - (self.t0_ms + self.t1_ms) / 2


def best_offset(samples: list[ClockSample]) -> float:
    if not samples:
        raise ValueError("no clock samples")
    return min(samples, key=lambda s: s.rtt).offset


class ServerClock:
    def __init__(self, clock: MonotonicClock | None = None) -> None:
        self.clock = clock or MonotonicClock()
        self.offset_ms: float | None = None
        self.last_rtt_ms: float | None = None

    def mono_ms(self) -> float:
        return self.clock.monotonic() * 1000.0

    @property
    def synced(self) -> bool:
        return self.offset_ms is not None

    def now(self) -> float:
        """Estimated Firebase server time in ms."""
        if self.offset_ms is None:
            # Before the first sync, fall back to wall time (good to NTP accuracy).
            return time.time() * 1000.0
        return self.mono_ms() + self.offset_ms

    def seconds_until(self, server_ms: float) -> float:
        return (server_ms - self.now()) / 1000.0

    async def sync(
        self, fetch_server_ts: Callable[[], Awaitable[float]], samples: int = 7
    ) -> float:
        """Run `samples` round trips and keep the shortest. Returns the offset in ms."""
        got: list[ClockSample] = []
        for _ in range(samples):
            t0 = self.mono_ms()
            server = await fetch_server_ts()
            t1 = self.mono_ms()
            got.append(ClockSample(t0, t1, server))
        best = min(got, key=lambda s: s.rtt)
        self.offset_ms = best.offset
        self.last_rtt_ms = best.rtt
        return best.offset
