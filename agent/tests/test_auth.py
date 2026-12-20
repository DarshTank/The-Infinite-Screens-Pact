import json
import urllib.request

import httpx
import pytest

from pact_agent.auth import LinkServer, MemoryTokenStore, NotLinked, TokenManager, jwt_email
from pact_agent.config import Config

CFG = Config("key", "https://db.example", "proj", "https://pact.example")


def transport(responses):
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(dict(httpx.QueryParams(request.content.decode())))
        return responses.pop(0)

    return httpx.MockTransport(handler), calls


class Clock:
    t = 0.0

    def __call__(self):
        return self.t


async def test_exchanges_and_refreshes_five_minutes_before_expiry():
    ok = lambda n: httpx.Response(
        200,
        json={"id_token": f"id{n}", "user_id": "uid1", "expires_in": "3600", "refresh_token": "r2"},
    )
    t, calls = transport([ok(1), ok(2)])
    store, clock = MemoryTokenStore("r1"), Clock()
    tm = TokenManager(CFG, store, transport=t, monotonic=clock)
    assert await tm.id_token() == "id1"
    assert tm.uid == "uid1" and calls[0]["refresh_token"] == "r1"
    assert store.token == "r2"  # rotated refresh token is saved
    clock.t = 3600 - 301
    assert await tm.id_token() == "id1"  # still fresh
    clock.t = 3600 - 299
    assert await tm.id_token() == "id2"  # inside the 5-minute margin
    assert calls[1]["refresh_token"] == "r2"


async def test_revoked_link_clears_the_keychain():
    t, _ = transport([httpx.Response(400, json={"error": {"message": "TOKEN_EXPIRED"}})])
    store = MemoryTokenStore("r1")
    tm = TokenManager(CFG, store, transport=t, monotonic=Clock())
    with pytest.raises(NotLinked):
        await tm.id_token()
    assert store.token is None


async def test_not_linked_without_a_token():
    tm = TokenManager(CFG, MemoryTokenStore(None), monotonic=Clock())
    with pytest.raises(NotLinked):
        await tm.id_token()


def _post(url, body, origin=None):
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode(),
        method="POST",
        headers={"Content-Type": "application/json"},
    )
    if origin:
        req.add_header("Origin", origin)
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code


def test_link_server_accepts_only_its_state_and_same_origin():
    store = MemoryTokenStore()
    srv = LinkServer(CFG, store)
    srv.start()
    try:
        base = f"http://127.0.0.1:{srv.port}"
        assert f"port={srv.port}" in srv.url() and srv.url().startswith(
            "https://pact.example/link-agent?"
        )
        assert _post(base + "/token", {"state": "wrong", "token": "x" * 40}) == 403
        assert (
            _post(
                base + "/token",
                {"state": srv.state, "token": "x" * 40},
                origin="https://evil.example",
            )
            == 403
        )
        assert store.token is None
        with urllib.request.urlopen(base + "/callback", timeout=10) as r:
            assert b"Linking the projector" in r.read()
        assert _post(base + "/token", {"state": srv.state, "token": "t" * 40}, origin=base) == 204
        assert store.token == "t" * 40 and srv.done.is_set()
    finally:
        srv.stop()


def _jwt(claims: dict) -> str:
    import base64

    body = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip("=")
    return f"e30.{body}.sig"


async def test_reads_the_email_claim_for_the_tray():
    token = _jwt({"email": "someone@example.com", "user_id": "uid1"})
    t, _ = transport(
        [httpx.Response(200, json={"id_token": token, "user_id": "uid1", "expires_in": "3600"})]
    )
    mgr = TokenManager(CFG, MemoryTokenStore("r1"), transport=t)
    assert mgr.email is None
    await mgr.id_token()
    assert mgr.email == "someone@example.com"


def test_jwt_email_tolerates_junk():
    assert jwt_email("not-a-jwt") is None
    assert jwt_email("a.!!!.c") is None
    assert jwt_email(_jwt({"sub": "x"})) is None
