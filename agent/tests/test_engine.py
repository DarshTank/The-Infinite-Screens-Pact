"""Scheduled execution, late and superseded commands, targets, tracks and auto-correct."""

import asyncio

from fakes import FakeDeck, server_clock

from pact_agent.sync import SyncEngine


def make(uid="me"):
    sc, fc = server_clock()
    deck = FakeDeck(fc)
    acks: list[tuple] = []

    async def on_ack(cid, status, err, at):
        acks.append((cid, status, err, at))

    async def nothing():
        pass

    eng = SyncEngine(uid, sc, lambda: deck, on_ack=on_ack, on_changed=nothing)
    return eng, deck, sc, fc, acks


def command(sc, type_, pos=60_000, lead=700, cid="c1", **kw):
    return {
        "id": cid,
        "type": type_,
        "positionMs": pos,
        "executeAt": sc.now() + lead,
        "issuedBy": "other",
        "issuedFrom": "d",
        "issuedAt": sc.now(),
        **kw,
    }


async def settle(eng):
    for _ in range(200):
        await asyncio.sleep(0)
    if eng._pending:
        await eng._pending
    for t in list(eng._background):
        await t


async def test_play_from_paused_preseeks_then_resumes_exactly_at_execute_at():
    eng, deck, sc, fc, acks = make()
    c = command(sc, "play", pos=60_000, lead=700)
    await eng.on_command(c)
    await settle(eng)
    seek = next(e for e in deck.log if e[0] == "seek")
    resume = next(e for e in deck.log if e[0] == "resume")
    assert seek[2] == 60_000
    assert seek[1] < resume[1]  # pre-seek happened before the resume
    resume_server = resume[1] * 1000 + sc.offset_ms
    assert 0 <= resume_server - c["executeAt"] < 5  # within 5 ms of executeAt
    assert acks[-1][:2] == ("c1", "done")
    assert abs(acks[-1][3] - c["executeAt"]) < 50  # the ack reports when it ran


async def test_pause_pauses_at_execute_at_then_rests_on_the_frame():
    eng, deck, sc, fc, acks = make()
    deck._playing = True
    c = command(sc, "pause", pos=90_000)
    await eng.on_command(c)
    await settle(eng)
    assert deck.actions()[:2] == ["pause", "seek"]
    assert deck.log[1][2] == 90_000
    assert not deck.playing


async def test_personal_offset_shifts_the_target():
    eng, deck, sc, fc, acks = make()
    eng.set_user_offset(-1_500)
    await eng.on_command(command(sc, "seek", pos=60_000))
    await settle(eng)
    assert deck.log[-1] == ("seek", deck.log[-1][1], 58_500)


async def test_late_play_acts_at_once_and_adds_lateness():
    eng, deck, sc, fc, acks = make()
    c = command(sc, "play", pos=60_000, lead=-1_200)  # arrived 1.2 s late
    await eng.on_command(c)
    await settle(eng)
    seek = next(e for e in deck.log if e[0] == "seek")
    assert abs(seek[2] - 61_200) < 5
    assert deck.playing


async def test_very_late_command_hard_resyncs_to_the_room_timeline():
    eng, deck, sc, fc, acks = make()
    c = command(sc, "play", pos=60_000, lead=-10_000)  # 10 s late
    await eng.on_command(c)
    await settle(eng)
    seek = next(e for e in deck.log if e[0] == "seek")
    resume = next(e for e in deck.log if e[0] == "resume")
    # target = where the room will be at the resume moment, 1.5 s ahead
    assert abs(seek[2] - (60_000 + 10_000 + 1_500)) < 20
    assert abs((resume[1] - seek[1]) * 1000 - 1_500) < 30


async def test_newer_command_supersedes_a_waiting_one():
    eng, deck, sc, fc, acks = make()
    first = command(sc, "seek", pos=10_000, lead=5_000, cid="old")
    await eng.on_command(first)
    await asyncio.sleep(0)
    second = command(sc, "seek", pos=20_000, lead=700, cid="new")
    await eng.on_command(second)
    await settle(eng)
    seeks = [e[2] for e in deck.log if e[0] == "seek"]
    assert seeks == [20_000]
    assert [a[0] for a in acks] == ["new"]


async def test_duplicate_ids_are_ignored():
    eng, deck, sc, fc, acks = make()
    c = command(sc, "seek")
    await eng.on_command(c)
    await settle(eng)
    await eng.on_command(dict(c))
    await settle(eng)
    assert len(acks) == 1


async def test_targeted_track_command_only_runs_on_its_laptop():
    eng, deck, sc, fc, acks = make(uid="me")
    await eng.on_command(
        {**command(sc, "set_subtitle", cid="t1"), "trackId": -1, "target": "someone-else"}
    )
    await settle(eng)
    assert deck.subtitle is None and not acks
    await eng.on_command({**command(sc, "set_subtitle", cid="t2"), "trackId": -1, "target": "me"})
    await settle(eng)
    assert deck.subtitle == -1 and acks[-1][:2] == ("t2", "done")


async def test_track_commands_do_not_cancel_a_waiting_play():
    eng, deck, sc, fc, acks = make()
    await eng.on_command(command(sc, "play", lead=2_000, cid="p"))
    await asyncio.sleep(0)
    await eng.on_command({**command(sc, "set_audio", cid="a"), "trackId": "english"})
    await settle(eng)
    assert {a[0] for a in acks} == {"p", "a"}
    assert deck.playing


async def test_failure_is_acked_with_the_error():
    eng, deck, sc, fc, acks = make()
    deck.fail_with = RuntimeError("VLC did not respond")
    await eng.on_command(command(sc, "seek"))
    await settle(eng)
    assert acks[-1][1:3] == ("failed", "VLC did not respond")


async def test_no_movie_open_fails_cleanly():
    eng, deck, sc, fc, acks = make()
    deck.loaded = False
    await eng.on_command(command(sc, "play"))
    await settle(eng)
    assert acks[-1][1:3] == ("failed", "No movie open")


async def run_ticks(eng, fc, seconds, step=0.5):
    for _ in range(int(seconds / step)):
        fc.t += step
        await eng.tick()
        await settle(eng)


async def test_auto_correct_band_two_second_drift_converges_without_a_jump():
    eng, deck, sc, fc, acks = make()
    await eng.on_command(command(sc, "play", pos=60_000))
    await settle(eng)
    deck._rebase()
    deck._anchor_pos -= 2_000  # fall 2 s behind
    await run_ticks(eng, fc, 4)  # past the 3 s quiet window
    assert deck.rate == 1.05
    await run_ticks(eng, fc, 45)
    assert abs(eng.drift_ms()) <= 300
    assert deck.rate == 1.0
    assert [a for a in deck.actions()[3:] if a == "seek"] == []  # no visible jump


async def test_auto_correct_quiet_window_after_a_command():
    eng, deck, sc, fc, acks = make()
    await eng.on_command(command(sc, "play", pos=60_000))
    await settle(eng)
    deck._rebase()
    deck._anchor_pos -= 1_000
    await run_ticks(eng, fc, 2)
    assert deck.rate == 1.0  # still inside the 3 s window


async def test_auto_correct_hard_resyncs_a_ten_second_drift():
    eng, deck, sc, fc, acks = make()
    await eng.on_command(command(sc, "play", pos=60_000))
    await settle(eng)
    deck._rebase()
    deck._anchor_pos += 10_000
    await run_ticks(eng, fc, 4)
    assert abs(eng.drift_ms()) < 50


async def test_auto_correct_off_does_nothing():
    eng, deck, sc, fc, acks = make()
    eng.set_settings({"autoCorrect": False, "driftToleranceMs": 300, "heartbeatMs": 2000})
    await eng.on_command(command(sc, "play", pos=60_000))
    await settle(eng)
    deck._rebase()
    deck._anchor_pos -= 2_000
    await run_ticks(eng, fc, 6)
    assert deck.rate == 1.0
    assert abs(eng.drift_ms() + 2_000) < 50


async def test_rejoin_mid_movie_jumps_to_the_room():
    eng, deck, sc, fc, acks = make()
    # The room started playing 60 s ago at 00:10:00; this agent restarted.
    c = command(sc, "play", pos=600_000, lead=-60_000)
    await eng.on_command(c, initial=True)
    await settle(eng)
    assert deck.playing
    assert abs(eng.drift_ms()) < 50
    assert not acks  # a rejoin is not an ack


async def test_freshly_opened_movie_ignores_an_old_session():
    eng, deck, sc, fc, acks = make()
    old = command(sc, "pause", pos=5_400_000, lead=-3 * 3600_000)
    await eng.on_command(old, initial=True)
    await settle(eng)
    eng.on_new_file()
    await eng.resync_if_fresh()
    await run_ticks(eng, fc, 5)
    assert deck.log == []
