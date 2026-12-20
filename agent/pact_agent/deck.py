"""The deck: one VLC player plus its position estimator and track state.

The sync engine talks to a Deck, never to VLC directly, so tests can swap in a
fake deck with an injectable clock.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol

from pact_agent.estimator import PositionEstimator
from pact_agent.tracks import StreamList, choose_audio, choose_subtitle, parse_streams
from pact_agent.vlc import VlcPlayer, VlcStatus

log = logging.getLogger(__name__)


class Deck(Protocol):
    @property
    def loaded(self) -> bool: ...
    @property
    def playing(self) -> bool: ...
    @property
    def rate(self) -> float: ...
    @property
    def confident(self) -> bool: ...
    def position_ms(self) -> float | None: ...
    async def poll(self) -> None: ...
    async def pause(self) -> None: ...
    async def resume(self) -> None: ...
    async def seek_ms(self, ms: float) -> None: ...
    async def set_rate(self, rate: float) -> None: ...
    async def set_audio(self, track: int | str) -> None: ...
    async def set_subtitle(self, track: int | str) -> None: ...


@dataclass
class TrackState:
    streams: StreamList = field(default_factory=StreamList)
    selected_audio: int = -1
    selected_subtitle: int = -1
    note: str | None = None

    def as_dict(self) -> dict:
        out: dict = {
            "audio": [s.as_track() for s in self.streams.audio][:64],
            "subtitles": [s.as_track() for s in self.streams.subtitles][:64],
            "selectedAudio": self.selected_audio,
            "selectedSubtitle": self.selected_subtitle,
        }
        if self.note:
            out["note"] = self.note[:200]
        return out


class VlcDeck:
    def __init__(self, player: VlcPlayer, mono_ms) -> None:
        self.player = player
        self._mono_ms = mono_ms
        self.est = PositionEstimator()
        self.last: VlcStatus | None = None
        self.tracks = TrackState()

    @property
    def file_name(self) -> str:
        return Path(self.player.file_path).name

    @property
    def loaded(self) -> bool:
        return self.player.running and self.last is not None and self.last.loaded

    @property
    def playing(self) -> bool:
        return bool(self.last and self.last.playing)

    @property
    def rate(self) -> float:
        return self.last.rate if self.last else 1.0

    @property
    def confident(self) -> bool:
        return self.est.confident

    @property
    def duration_ms(self) -> float:
        if self.player.length_ms_precise:
            return self.player.length_ms_precise
        return (self.last.length_s * 1000.0) if self.last else 0.0

    def position_ms(self) -> float | None:
        return self.est.estimate(self._mono_ms())

    def _observe(self, st: VlcStatus) -> None:
        self.last = st
        if st.loaded:
            self.est.observe(
                self._mono_ms(), self.player.position_ms(st), playing=st.playing, rate=st.rate
            )

    async def poll(self) -> None:
        self._observe(await self.player.status())

    def _after_jump(self, playing: bool, position_ms: float | None) -> None:
        self.est.reset(playing=playing, rate=self.rate, position_ms=position_ms)

    async def pause(self) -> None:
        st = await self.player.pause()
        self.last = st
        self._after_jump(False, self.player.position_ms(st))

    async def resume(self) -> None:
        st = await self.player.resume()
        self.last = st
        self._after_jump(True, None)

    async def seek_ms(self, ms: float) -> None:
        st = await self.player.seek_ms(ms)
        self.last = st
        self._after_jump(self.playing, ms)

    async def set_rate(self, rate: float) -> None:
        st = await self.player.set_rate(rate)
        self.last = st
        self._after_jump(self.playing, None)

    def refresh_streams(self) -> None:
        if self.last:
            self.tracks.streams = parse_streams(self.last.category)

    async def set_audio(self, track: int | str) -> None:
        self.refresh_streams()
        if track == "english":
            chosen = choose_audio(self.tracks.streams.audio)
            if chosen is None:
                return  # no English audio: leave VLC's choice
            track = chosen
        await self.player.set_audio(int(track))
        self.tracks.selected_audio = int(track)

    async def set_subtitle(self, track: int | str) -> None:
        self.refresh_streams()
        note = None
        if track == "english":
            track, note = choose_subtitle(self.tracks.streams.subtitles)
        await self.player.set_subtitle(int(track))
        self.tracks.selected_subtitle = int(track)
        self.tracks.note = note

    async def apply_english(self) -> None:
        """The English rule: run on every movie load."""
        self.refresh_streams()
        audio = choose_audio(self.tracks.streams.audio)
        if audio is not None:
            await self.player.set_audio(audio)
            self.tracks.selected_audio = audio
        elif self.tracks.streams.audio:
            self.tracks.selected_audio = self.tracks.streams.audio[0].id
        await self.set_subtitle("english")
