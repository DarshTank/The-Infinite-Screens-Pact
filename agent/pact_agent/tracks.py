"""English audio and subtitle selection.

How VLC 3.x numbers tracks (verified against VLC 3.0.24 on Windows with the
test MKV from scripts/make-test-video.ps1):

* status.json -> information.category lists every elementary stream as
  "Stream N" with Type, Language and Description.
* The id that `audio_track&val=<id>` and `subtitle_track&val=<id>` take is that
  same N. In the test MKV: video = 0, audio hin = 1, audio eng = 2,
  subtitles hin = 3, subtitles eng = 4. `subtitle_track&val=-1` turns subtitles off.
* status.json does not report which track is currently selected, and
  "Decoded_format" stays on a stream after switching away from it, so it cannot
  be used to read the selection either. The agent therefore always sets both
  tracks explicitly after a file loads and remembers what it chose.
* VLC reports Language as a display name ("English", "Hindi"), not an ISO code.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

ENGLISH = {"en", "eng", "english", "en-us", "en-gb", "en_us", "en_gb"}
_FORCED = re.compile(r"\bforced\b", re.I)
_SDH = re.compile(r"\b(sdh|cc|hearing impaired|closed captions?)\b", re.I)
_ENGLISH_WORD = re.compile(r"\benglish\b|\beng\b", re.I)


@dataclass
class Stream:
    id: int
    kind: str  # "audio" | "subtitle"
    lang: str
    label: str

    def as_track(self) -> dict:
        return {"id": self.id, "lang": self.lang[:32], "label": self.label[:200]}


@dataclass
class TrackChoice:
    audio: int | None  # None: leave VLC's choice
    subtitle: int  # -1: off
    note: str | None = None


@dataclass
class StreamList:
    audio: list[Stream] = field(default_factory=list)
    subtitles: list[Stream] = field(default_factory=list)


def parse_streams(category: dict) -> StreamList:
    """Read audio and subtitle streams from status.json information.category."""
    out = StreamList()
    for key, info in (category or {}).items():
        m = re.fullmatch(r"Stream (\d+)", key)
        if not m or not isinstance(info, dict):
            continue
        kind = str(info.get("Type", "")).lower()
        lang = str(info.get("Language", "")).strip()
        label = str(info.get("Description", "")).strip() or lang or f"Track {m.group(1)}"
        stream = Stream(int(m.group(1)), kind, lang, label)
        if kind == "audio":
            out.audio.append(stream)
        elif kind == "subtitle":
            out.subtitles.append(stream)
    out.audio.sort(key=lambda s: s.id)
    out.subtitles.sort(key=lambda s: s.id)
    return out


def is_english_lang(lang: str) -> bool:
    return lang.strip().lower() in ENGLISH


def is_english(stream: Stream) -> bool:
    """Language field first, then the track name."""
    if stream.lang:
        return is_english_lang(stream.lang)
    return bool(_ENGLISH_WORD.search(stream.label))


def _english_by_name(streams: list[Stream]) -> list[Stream]:
    # Fallback for tracks whose language tag is missing or wrong.
    return [s for s in streams if _ENGLISH_WORD.search(s.label)]


def choose_audio(streams: list[Stream]) -> int | None:
    english = [s for s in streams if s.lang and is_english_lang(s.lang)]
    if not english:
        english = _english_by_name(streams)
    return english[0].id if english else None


def choose_subtitle(streams: list[Stream]) -> tuple[int, str | None]:
    """Prefer a full English track over Forced or SDH; use Forced if it is all there is."""
    english = [s for s in streams if s.lang and is_english_lang(s.lang)]
    if not english:
        english = _english_by_name(streams)
    if not english:
        return -1, "No English subtitles in this file"
    full = [s for s in english if not _FORCED.search(s.label) and not _SDH.search(s.label)]
    if full:
        return full[0].id, None
    sdh = [s for s in english if not _FORCED.search(s.label)]
    if sdh:
        return sdh[0].id, None
    return english[0].id, "Only forced English subtitles in this file"


def choose_tracks(streams: StreamList) -> TrackChoice:
    sub, note = choose_subtitle(streams.subtitles)
    return TrackChoice(audio=choose_audio(streams.audio), subtitle=sub, note=note)
