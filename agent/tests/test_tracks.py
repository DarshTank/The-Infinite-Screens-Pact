from pact_agent.tracks import choose_tracks, parse_streams

# information.category as VLC 3.0.24 reported it for scripts/make-test-video output.
VLC_TEST_MKV = {
    "Stream 0": {"Type": "Video", "Codec": "H264 - MPEG-4 AVC (part 10) (avc1)"},
    "Stream 1": {"Type": "Audio", "Description": "Hindi (440 Hz)", "Language": "Hindi"},
    "Stream 2": {"Type": "Audio", "Description": "English (660 Hz beeps)", "Language": "English"},
    "Stream 3": {"Type": "Subtitle", "Description": "Hindi", "Language": "Hindi"},
    "Stream 4": {"Type": "Subtitle", "Description": "English", "Language": "English"},
    "meta": {"filename": "t.mkv"},
}


def test_parses_vlc_streams_with_their_ids():
    s = parse_streams(VLC_TEST_MKV)
    assert [(t.id, t.lang) for t in s.audio] == [(1, "Hindi"), (2, "English")]
    assert [(t.id, t.lang) for t in s.subtitles] == [(3, "Hindi"), (4, "English")]


def test_switches_from_hindi_defaults_to_english():
    c = choose_tracks(parse_streams(VLC_TEST_MKV))
    assert (c.audio, c.subtitle, c.note) == (2, 4, None)


def _subs(*items):
    cat = {"Stream 1": {"Type": "Audio", "Language": "English"}}
    for i, (lang, desc) in enumerate(items, start=2):
        cat[f"Stream {i}"] = {"Type": "Subtitle", "Language": lang, "Description": desc}
    return parse_streams(cat)


def test_prefers_full_english_over_forced_and_sdh():
    c = choose_tracks(_subs(("English", "Forced"), ("English", "SDH"), ("English", "English")))
    assert c.subtitle == 4


def test_sdh_beats_forced_when_no_full_track():
    assert (
        choose_tracks(_subs(("English", "English Forced"), ("English", "English SDH"))).subtitle
        == 3
    )


def test_uses_forced_if_it_is_all_there_is():
    c = choose_tracks(_subs(("Hindi", "Hindi"), ("English", "Forced")))
    assert c.subtitle == 3
    assert c.note and "forced" in c.note.lower()


def test_no_english_subtitles_turns_them_off():
    c = choose_tracks(_subs(("Hindi", "Hindi"), ("French", "Français")))
    assert c.subtitle == -1
    assert c.note == "No English subtitles in this file"


def test_language_codes_and_name_fallback():
    cat = {
        "Stream 1": {"Type": "Audio", "Language": "", "Description": "Commentary"},
        "Stream 2": {"Type": "Audio", "Language": "", "Description": "English 5.1"},
        "Stream 3": {"Type": "Subtitle", "Language": "eng", "Description": "Track 3"},
    }
    c = choose_tracks(parse_streams(cat))
    assert (c.audio, c.subtitle) == (2, 3)


def test_no_english_audio_leaves_vlcs_choice():
    cat = {"Stream 1": {"Type": "Audio", "Language": "Hindi"}}
    assert choose_tracks(parse_streams(cat)).audio is None
