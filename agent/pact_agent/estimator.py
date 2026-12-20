"""Playback position estimator.

VLC 3.0.24 measured (see README "VLC findings"):
* status.json `time` is whole seconds and steps irregularly (0.95-1.12 s apart).
* `position` (0..1) times the precise length is finer, but VLC refreshes it
  only about every 255 ms, and each value is up to ~0.12 s off a straight line.

So the estimator records the moment each reading *changes* (accurate to half
the poll interval), fits a line of fixed slope = rate through the recent change
points, and extrapolates on the monotonic clock. Averaging ~10 change points
brings the error to a few tens of ms. Any seek, pause or rate change resets it.
"""

from __future__ import annotations

from collections import deque
from dataclasses import dataclass


@dataclass
class Reading:
    mono_ms: float
    position_ms: float


class PositionEstimator:
    def __init__(self, window: int = 12) -> None:
        self.window = window
        self._points: deque[Reading] = deque(maxlen=window)
        self._last_value: float | None = None
        self._last_poll_ms: float | None = None
        self.playing = False
        self.rate = 1.0
        self._frozen_ms: float | None = None

    def reset(self, *, playing: bool, rate: float, position_ms: float | None = None) -> None:
        self._points.clear()
        self._last_value = None
        self._last_poll_ms = None
        self.playing = playing
        self.rate = rate
        self._frozen_ms = position_ms

    def observe(self, mono_ms: float, position_ms: float, *, playing: bool, rate: float) -> None:
        if playing != self.playing or abs(rate - self.rate) > 1e-3:
            self.reset(playing=playing, rate=rate)
        if not playing:
            self._frozen_ms = position_ms
            self._last_value = position_ms
            self._last_poll_ms = mono_ms
            return
        if self._last_value is None or abs(position_ms - self._last_value) > 0.5:
            # The value changed somewhere between the previous poll and this one.
            t = mono_ms if self._last_poll_ms is None else (mono_ms + self._last_poll_ms) / 2
            if self._last_value is not None and self._points:
                predicted = self._predict(t)
                if abs(position_ms - predicted) > 1500:
                    # A jump (external seek): start over.
                    self._points.clear()
            self._points.append(Reading(t, position_ms))
        self._last_value = position_ms
        self._last_poll_ms = mono_ms

    def _intercept(self) -> float:
        # Fixed slope = rate: intercept is the mean of (p - rate * t).
        return sum(p.position_ms - self.rate * p.mono_ms for p in self._points) / len(self._points)

    def _predict(self, mono_ms: float) -> float:
        return self._intercept() + self.rate * mono_ms

    def estimate(self, mono_ms: float) -> float | None:
        if not self.playing:
            return self._frozen_ms
        if not self._points:
            return self._last_value
        return max(0.0, self._predict(mono_ms))

    @property
    def confident(self) -> bool:
        return not self.playing or len(self._points) >= 3
