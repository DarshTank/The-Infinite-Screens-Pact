"""Message shapes and constants for /pact.

Mirror of packages/protocol/src (TypeScript) and packages/protocol/schema.json.
Change all three together, plus the security rules.
"""

from __future__ import annotations

from typing import Final, Literal, NotRequired, TypedDict

ROOT: Final = "pact"

COMMAND_TYPES: Final = (
    "play",
    "pause",
    "seek",
    "nudge",
    "set_audio",
    "set_subtitle",
    "set_rate",
)
CommandType = Literal["play", "pause", "seek", "nudge", "set_audio", "set_subtitle", "set_rate"]

ACK_STATUSES: Final = ("done", "failed")
DEVICE_KINDS: Final = ("agent", "controller")

TRACK_ENGLISH: Final = "english"
TRACK_OFF: Final = -1

# Timing (ms) — keep equal to packages/protocol/src/constants.ts
COMMAND_LEAD_MS: Final = 700
MAX_EXECUTE_AHEAD_MS: Final = 10_000
LATE_TOLERANCE_MS: Final = 3_000
POST_COMMAND_QUIET_MS: Final = 3_000
HARD_RESYNC_LEAD_MS: Final = 1_500
AGENT_PRESENCE_INTERVAL_MS: Final = 20_000
CLOCK_SYNC_SAMPLES: Final = 7
CLOCK_SYNC_INTERVAL_MS: Final = 10 * 60_000
FINGERPRINT_CHUNK_BYTES: Final = 4 * 1024 * 1024

AUTO_CORRECT_SETTLE_MS: Final = 100
AUTO_CORRECT_HARD_RESYNC_MS: Final = 3_000
CATCH_UP_RATE: Final = 1.05
SLOW_DOWN_RATE: Final = 0.95

USER_OFFSET_MIN_MS: Final = -60_000
USER_OFFSET_MAX_MS: Final = 60_000


class Settings(TypedDict):
    autoCorrect: bool
    driftToleranceMs: float
    heartbeatMs: float


DEFAULT_SETTINGS: Final[Settings] = {
    "autoCorrect": True,
    "driftToleranceMs": 300,
    "heartbeatMs": 2_000,
}


class Command(TypedDict):
    id: str
    type: CommandType
    executeAt: float
    issuedBy: str
    issuedFrom: str
    issuedAt: float
    positionMs: NotRequired[float]
    deltaMs: NotRequired[float]
    trackId: NotRequired[int | str]
    rate: NotRequired[float]
    target: NotRequired[str]


class PlaybackState(TypedDict):
    positionMs: float
    playing: bool
    rate: float
    reportedAt: float | dict[str, str]  # number, or {".sv": "timestamp"} on write


class Ack(TypedDict):
    commandId: str
    status: Literal["done", "failed"]
    at: float | dict[str, str]
    error: NotRequired[str]


class Track(TypedDict):
    id: int
    lang: str
    label: str


SERVER_TIMESTAMP: Final = {".sv": "timestamp"}


def path(*parts: str) -> str:
    """Build a database path under /pact, e.g. path("state", uid) -> "pact/state/<uid>"."""
    return "/".join((ROOT, *parts))
