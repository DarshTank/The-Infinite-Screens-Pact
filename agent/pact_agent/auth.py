"""Agent sign-in: browser link flow, token refresh, keychain storage.

1. The agent opens a one-shot HTTP server on 127.0.0.1:<random port> and opens
   <controller>/link-agent?port=<port>&state=<random> in the browser.
2. The user signs in with Google there and clicks "Link this laptop"; the page
   redirects to http://127.0.0.1:<port>/callback#state=…&token=<refresh token>.
3. The callback page (served here) reads the fragment and POSTs it to /token on
   the same origin. The agent checks `state` and stores the refresh token in
   the OS keychain via `keyring`.
4. The refresh token is exchanged at securetoken.googleapis.com for an ID token,
   refreshed ~5 minutes before expiry, and used as ?auth=<idToken> on the
   Realtime Database REST API. The agent therefore acts as that user and the
   same security rules apply. Tokens are never logged.
"""

from __future__ import annotations

import asyncio
import json
import logging
import secrets
import threading
import time
import webbrowser
from dataclasses import dataclass
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlencode

import httpx

from pact_agent.config import APP_ID, Config

log = logging.getLogger(__name__)

KEYRING_SERVICE = APP_ID
KEYRING_USER = "firebase-refresh-token"
REFRESH_MARGIN_S = 5 * 60


class AuthError(RuntimeError):
    pass


class NotLinked(AuthError):
    pass


class TokenStore:
    """Refresh token in the OS keychain (Windows Credential Manager, macOS Keychain…)."""

    def load(self) -> str | None:
        import keyring

        try:
            return keyring.get_password(KEYRING_SERVICE, KEYRING_USER)
        except Exception:  # keyring backend errors
            log.exception("Could not read the keychain")
            return None

    def save(self, token: str) -> None:
        import keyring

        keyring.set_password(KEYRING_SERVICE, KEYRING_USER, token)

    def clear(self) -> None:
        import keyring

        try:
            keyring.delete_password(KEYRING_SERVICE, KEYRING_USER)
        except Exception:
            pass


class MemoryTokenStore(TokenStore):
    def __init__(self, token: str | None = None) -> None:
        self.token = token

    def load(self) -> str | None:
        return self.token

    def save(self, token: str) -> None:
        self.token = token

    def clear(self) -> None:
        self.token = None


def jwt_email(token: str) -> str | None:
    """The `email` claim of an ID token, for display only (never trusted for access)."""
    import base64
    import json

    try:
        payload = token.split(".")[1]
        payload += "=" * (-len(payload) % 4)
        claims = json.loads(base64.urlsafe_b64decode(payload))
    except (IndexError, ValueError):
        return None
    email = claims.get("email") if isinstance(claims, dict) else None
    return email if isinstance(email, str) else None


@dataclass
class IdToken:
    token: str
    uid: str
    expires_at: float  # time.monotonic() seconds
    email: str | None = None


class TokenManager:
    def __init__(
        self,
        cfg: Config,
        store: TokenStore,
        *,
        transport: httpx.AsyncBaseTransport | None = None,
        monotonic=time.monotonic,
    ) -> None:
        self.cfg = cfg
        self.store = store
        self._monotonic = monotonic
        self._client = httpx.AsyncClient(timeout=15.0, transport=transport)
        self._current: IdToken | None = None
        self._lock = asyncio.Lock()

    @property
    def uid(self) -> str | None:
        return self._current.uid if self._current else None

    @property
    def email(self) -> str | None:
        return self._current.email if self._current else None

    def linked(self) -> bool:
        return bool(self.store.load())

    def needs_refresh(self) -> bool:
        return (
            self._current is None
            or self._monotonic() >= self._current.expires_at - REFRESH_MARGIN_S
        )

    async def id_token(self, force: bool = False) -> str:
        async with self._lock:
            if force or self.needs_refresh():
                await self._refresh()
            assert self._current is not None
            return self._current.token

    async def _refresh(self) -> None:
        refresh = self.store.load()
        if not refresh:
            raise NotLinked("This laptop is not linked yet")
        r = await self._client.post(
            f"https://securetoken.googleapis.com/v1/token?key={self.cfg.api_key}",
            data={"grant_type": "refresh_token", "refresh_token": refresh},
        )
        if r.status_code != 200:
            reason = ""
            try:
                reason = r.json().get("error", {}).get("message", "")
            except ValueError:
                pass
            if reason in {
                "TOKEN_EXPIRED",
                "INVALID_REFRESH_TOKEN",
                "USER_DISABLED",
                "USER_NOT_FOUND",
            }:
                self.store.clear()
                raise NotLinked(f"The link was revoked ({reason}). Relink this laptop.")
            raise AuthError(f"Token refresh failed (HTTP {r.status_code} {reason})".strip())
        body = r.json()
        if body.get("refresh_token") and body["refresh_token"] != refresh:
            self.store.save(body["refresh_token"])
        self._current = IdToken(
            token=body["id_token"],
            uid=body["user_id"],
            expires_at=self._monotonic() + float(body.get("expires_in", 3600)),
            email=jwt_email(body["id_token"]),
        )
        log.info("ID token refreshed for uid %s…", self._current.uid[:6])

    def seconds_until_refresh(self) -> float:
        if not self._current:
            return 0.0
        return max(0.0, self._current.expires_at - REFRESH_MARGIN_S - self._monotonic())

    async def aclose(self) -> None:
        await self._client.aclose()


# --------------------------------------------------------------------------- link flow

_CALLBACK_PAGE = """<!doctype html><html lang="en"><meta charset="utf-8">
<title>Linking the projector</title>
<style>
body{background:#0a0a0b;color:#ede6d6;font:16px system-ui;display:grid;
  place-items:center;min-height:100vh;margin:0}
p{max-width:28rem;text-align:center}b{color:#e8a33d;font-weight:600;letter-spacing:.2em;text-transform:uppercase;font-size:12px}</style>
<body><p><b>Linking the projector</b><br><br><span id="m">Handing over the reel…</span></p>
<script>
const p = new URLSearchParams(location.hash.slice(1));
history.replaceState(null, "", "/callback");
fetch("/token", {method: "POST", headers: {"Content-Type": "application/json"},
  body: JSON.stringify({state: p.get("state"), token: p.get("token")})})
 .then(r => { document.getElementById("m").textContent = r.ok
   ? "Linked. You can close this tab; the agent is in your system tray."
   : "That link did not match. Start again from the tray agent: Relink account."; })
 .catch(() => { document.getElementById("m").textContent =
   "The agent stopped listening. Start again from the tray."; });
</script></body></html>"""


class LinkServer:
    """One-shot local server that receives the refresh token from the browser."""

    def __init__(self, cfg: Config, store: TokenStore) -> None:
        self.cfg = cfg
        self.store = store
        self.state = secrets.token_urlsafe(24)
        self.done = threading.Event()
        self.error: str | None = None
        self._server: ThreadingHTTPServer | None = None

    @property
    def port(self) -> int:
        assert self._server is not None
        return int(self._server.server_address[1])

    def url(self) -> str:
        return f"{self.cfg.controller_url}/link-agent?" + urlencode(
            {"port": self.port, "state": self.state}
        )

    def start(self) -> None:
        link = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args) -> None:  # never log requests (they carry tokens)
                pass

            def _host_ok(self) -> bool:
                host = (self.headers.get("Host") or "").split(":")[0]
                return host in ("127.0.0.1", "localhost")

            def do_GET(self) -> None:
                if not self._host_ok() or self.path.split("?")[0] != "/callback":
                    self.send_error(404)
                    return
                body = _CALLBACK_PAGE.encode()
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Referrer-Policy", "no-referrer")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def do_POST(self) -> None:
                if not self._host_ok() or self.path != "/token":
                    self.send_error(404)
                    return
                # Same-origin only: the callback page lives on this server.
                origin = self.headers.get("Origin")
                if origin and origin not in (
                    f"http://127.0.0.1:{link.port}",
                    f"http://localhost:{link.port}",
                ):
                    self.send_error(403)
                    return
                try:
                    length = min(int(self.headers.get("Content-Length") or 0), 16_384)
                    data = json.loads(self.rfile.read(length) or b"{}")
                except (ValueError, json.JSONDecodeError):
                    self.send_error(400)
                    return
                state, token = data.get("state"), data.get("token")
                if not isinstance(state, str) or not secrets.compare_digest(state, link.state):
                    self.send_error(403)
                    return
                if not isinstance(token, str) or len(token) < 20:
                    self.send_error(400)
                    return
                link.store.save(token)
                self.send_response(204)
                self.end_headers()
                link.done.set()

        self._server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=self._server.serve_forever, daemon=True, name="link-server").start()

    def open_browser(self) -> None:
        webbrowser.open(self.url())

    def stop(self) -> None:
        if self._server:
            self._server.shutdown()
            self._server.server_close()

    async def wait(self, limit_s: float = 600.0) -> bool:
        ok = await asyncio.to_thread(self.done.wait, limit_s)
        self.stop()
        return ok
