import random

from pact_agent.estimator import PositionEstimator


def simulate(
    est, start_ms, seconds, *, rate=1.0, refresh_ms=255, poll_ms=100, jitter_ms=110, seed=1
):
    """VLC refreshes `position` every ~255 ms with up to ±110 ms error; we poll every 100 ms."""
    rng = random.Random(seed)
    true0 = 50_000.0
    reported = None
    next_refresh = start_ms - 218.0  # VLC refreshes off the poll grid
    t = start_ms
    while t < start_ms + seconds * 1000:
        while t >= next_refresh:
            # the value describes the moment VLC refreshed it, not the moment we polled
            reported = true0 + (next_refresh - start_ms) * rate + rng.uniform(-jitter_ms, jitter_ms)
            next_refresh += refresh_ms
        est.observe(t, reported, playing=True, rate=rate)
        t += poll_ms
    true_now = true0 + (t - start_ms) * rate
    return t, true_now


def test_estimate_is_within_50ms_despite_jittery_readings():
    for seed in range(20):
        est = PositionEstimator()
        t, true_now = simulate(est, 0.0, 4.0, seed=seed)
        assert abs(est.estimate(t) - true_now) < 50, seed


def test_tracks_rate_changes():
    est = PositionEstimator()
    t, true_now = simulate(est, 0.0, 4.0, rate=1.05)
    assert abs(est.estimate(t) - true_now) < 60


def test_paused_reports_the_frozen_position():
    est = PositionEstimator()
    est.observe(0, 12_000, playing=False, rate=1.0)
    assert est.estimate(99_999) == 12_000


def test_reset_on_pause_play_and_jump():
    est = PositionEstimator()
    simulate(est, 0.0, 2.0)
    est.observe(2_100, 50_000, playing=False, rate=1.0)
    assert est.estimate(5_000) == 50_000
    # a jump while playing (external seek) starts the fit over
    est2 = PositionEstimator()
    t, _ = simulate(est2, 0.0, 2.0)
    est2.observe(t, 900_000, playing=True, rate=1.0)
    est2.observe(t + 100, 900_000, playing=True, rate=1.0)
    assert abs(est2.estimate(t + 100) - 900_000) < 200
