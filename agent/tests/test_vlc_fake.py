"""VlcPlayer against a fake VLC HTTP server built on http.server."""

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import pytest

from pact_agent.vlc import VlcError, VlcPlayer


class FakeVlc:
    def __init__(self, password: str, length_s: float = 120.021):
        self.password = password
        self.length = length_s
        self.time = 0.0
        self.state = "paused"
        self.commands: list[tuple[str, str | None]] = []

    def status(self):
        return {
            "state": self.state,
            "time": int(self.time),
            "length": round(self.length),
            "position": self.time / self.length,
            "rate": 1.0,
            "information": {"category": {"Stream 1": {"Type": "Audio", "Language": "English"}}},
        }

    def handle(self, command, val):
        self.commands.append((command, val))
        if command == "seek":
            if val.endswith("%"):
                self.time = float(val[:-1]) / 100 * self.length
            else:
                self.time = float(int(val))  # VLC: whole seconds only
        elif command == "pl_forcepause":
            self.state = "paused"
        elif command == "pl_forceresume":
            self.state = "playing"


@pytest.fixture
def fake():
    holder = {}

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def do_GET(self):
            vlc = holder["vlc"]
            import base64

            expected = "Basic " + base64.b64encode(f":{vlc.password}".encode()).decode()
            if self.headers.get("Authorization") != expected:
                self.send_response(401)
                self.end_headers()
                return
            q = parse_qs(urlparse(self.path).query)
            if "command" in q:
                vlc.handle(q["command"][0], q.get("val", [None])[0])
            body = json.dumps(vlc.status()).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(body)

    srv = ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    holder["srv"] = srv
    yield holder
    srv.shutdown()


def player_for(holder):
    p = VlcPlayer("vlc", "movie.mkv")
    p.port = holder["srv"].server_address[1]
    import httpx

    p._client = httpx.AsyncClient(
        base_url=f"http://127.0.0.1:{p.port}", auth=("", p._password), timeout=2
    )
    holder["vlc"] = FakeVlc(p._password)
    return p


async def test_status_and_commands(fake):
    p = player_for(fake)
    st = await p.status()
    assert st.loaded and not st.playing and st.length_s == 120
    await p.resume()
    assert (await p.status()).playing
    await p.close()


async def test_seeks_whole_seconds_until_calibrated_then_by_percentage(fake):
    p = player_for(fake)
    await p.seek_ms(30_600)
    assert fake["vlc"].commands[-1] == ("seek", "31")
    assert await p.calibrate_length(at_seconds=1) == pytest.approx(120_021, abs=1)
    await p.seek_ms(30_600)
    cmd, val = fake["vlc"].commands[-1]
    assert cmd == "seek" and val.endswith("%")
    assert p.position_ms(await p.status()) == pytest.approx(30_600, abs=2)
    await p.close()


async def test_wrong_password_is_reported(fake):
    p = player_for(fake)
    fake["vlc"].password = "other"
    with pytest.raises(VlcError, match="password"):
        await p.status()
    await p.close()
