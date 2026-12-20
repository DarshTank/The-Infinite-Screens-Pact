import pytest

from pact_agent.sync import (
    Timeline,
    apply_command,
    autocorrect_decision,
    plan_command,
    rejoin_allowed,
    target_position,
)


def cmd(type_, pos=60_000, at=10_000.0, **kw):
    return {"id": "c", "type": type_, "positionMs": pos, "executeAt": at, **kw}


class TestPlan:
    def test_future_is_scheduled(self):
        p = plan_command(cmd("play", at=10_700), 10_000)
        assert (p.mode, p.wait_ms) == ("scheduled", 700)

    def test_up_to_3s_late_runs_at_once(self):
        p = plan_command(cmd("play", at=10_000), 12_999)
        assert (p.mode, p.lateness_ms) == ("late", 2_999)

    def test_over_3s_late_is_a_hard_resync(self):
        assert plan_command(cmd("play", at=10_000), 13_001).mode == "resync"

    def test_late_play_adds_lateness_to_target(self):
        c = cmd("play", pos=60_000, at=10_000)
        assert target_position(c, 0, plan_command(c, 11_500)) == 61_500

    def test_late_pause_does_not(self):
        c = cmd("pause", pos=60_000, at=10_000)
        assert target_position(c, 0, plan_command(c, 11_500)) == 60_000

    def test_personal_offset_applies(self):
        c = cmd("seek", pos=60_000, at=10_000)
        assert target_position(c, -400, plan_command(c, 9_000)) == 59_600


class TestTimeline:
    def test_play_runs_pause_freezes_seek_keeps_state(self):
        t = apply_command(None, cmd("play", 60_000, 10_000))
        assert t.expected(13_500) == 63_500
        t = apply_command(t, cmd("seek", 5_000, 20_000))
        assert t.playing and t.expected(21_000) == 6_000
        t = apply_command(t, cmd("pause", 7_000, 22_000))
        assert t.expected(99_999) == 7_000
        t2 = apply_command(
            t, {"id": "x", "type": "set_audio", "trackId": "english", "executeAt": 0}
        )
        assert t2 is t


class TestAutoCorrect:
    @pytest.mark.parametrize("drift", [0, 150, -299])
    def test_under_tolerance_does_nothing(self, drift):
        assert autocorrect_decision(drift, 1.0, 300).action == "none"

    def test_behind_speeds_up_ahead_slows_down(self):
        assert autocorrect_decision(-800, 1.0, 300).rate == 1.05
        assert autocorrect_decision(800, 1.0, 300).rate == 0.95

    def test_back_to_normal_within_100ms(self):
        assert autocorrect_decision(-90, 1.05, 300).rate == 1.0
        assert autocorrect_decision(-150, 1.05, 300).action == "none"  # keep nudging

    def test_overshoot_steers_back(self):
        assert autocorrect_decision(250, 1.05, 300).rate == 0.95

    def test_over_3s_is_a_hard_resync(self):
        assert autocorrect_decision(3_001, 1.0, 300).action == "resync"
        assert autocorrect_decision(-10_000, 1.05, 300).action == "resync"

    def test_tolerance_setting_is_respected(self):
        assert autocorrect_decision(500, 1.0, 600).action == "none"


def test_rejoin_only_joins_a_recent_session():
    playing = Timeline(60_000, 0, True)
    assert rejoin_allowed(playing, 3_600_000, 7_200_000)
    assert not rejoin_allowed(playing, 7 * 3_600_000, 99_999_999)  # too old
    assert not rejoin_allowed(playing, 3_600_000, 1_000_000)  # past the end of this file
    paused = Timeline(60_000, 0, False)
    assert rejoin_allowed(paused, 10 * 60_000, 7_200_000)
    assert not rejoin_allowed(paused, 30 * 60_000, 7_200_000)
