from fakes import FakeClock

from pact_agent.clock import ClockSample, ServerClock, best_offset


def test_offset_uses_the_shortest_round_trip():
    samples = [
        ClockSample(0, 300, 10_000),  # slow: offset 9 850
        ClockSample(1000, 1040, 11_000),  # fast: offset 9 980
        ClockSample(2000, 2200, 12_050),
    ]
    assert best_offset(samples) == 9_980


async def test_sync_estimates_server_time_on_the_monotonic_clock():
    fc = FakeClock(start=100.0)
    sc = ServerClock(fc)
    true_offset = 1_700_000_000_000.0
    rtts = iter([0.2, 0.03, 0.15, 0.4, 0.05, 0.3, 0.1])

    async def fetch():
        rtt = next(rtts)
        fc.t += rtt / 2
        server = fc.t * 1000 + true_offset
        fc.t += rtt / 2
        return server

    await sc.sync(fetch, samples=7)
    assert abs(sc.offset_ms - true_offset) < 1
    assert sc.last_rtt_ms == 30.0
    fc.t += 600
    assert abs(sc.now() - (fc.t * 1000 + true_offset)) < 1
