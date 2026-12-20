"""Firebase Realtime Database over REST: writes and server-sent-event streams.

Streams use Accept: text/event-stream with ?auth=<idToken>. Events: `put` and
`patch` carry {"path", "data"}; `keep-alive` is a heartbeat; `cancel` (rules
now deny the read) and `auth_revoked` (the ID token expired) end the stream,
after which the caller refreshes the token and reconnects with exponential
backoff (1 s doubling to 30 s).
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass
from typing import Any

import httpx
from httpx_sse import aconnect_sse

log = logging.getLogger(__name__)

TokenFn = Callable[[bool], Awaitable[str]]


class RtdbError(RuntimeError):
    def __init__(self, status: int, message: str) -> None:
        super().__init__(f"HTTP {status}: {message}")
        self.status = status


class StreamEnded(RuntimeError):
    """The server cancelled the stream or revoked its auth."""


@dataclass
class StreamEvent:
    event: str  # "put" | "patch"
    path: str
    data: Any


def apply_event(current: Any, ev: StreamEvent) -> Any:
    """Fold a put/patch event into a local copy of the streamed value."""
    parts = [p for p in ev.path.split("/") if p]
    if not parts:
        if ev.event == "put":
            return ev.data
        base = dict(current) if isinstance(current, dict) else {}
        for k, v in (ev.data or {}).items():
            if v is None:
                base.pop(k, None)
            else:
                base[k] = v
        return base
    root = dict(current) if isinstance(current, dict) else {}
    node = root
    for p in parts[:-1]:
        child = node.get(p)
        child = dict(child) if isinstance(child, dict) else {}
        node[p] = child
        node = child
    leaf = parts[-1]
    if ev.event == "put":
        if ev.data is None:
            node.pop(leaf, None)
        else:
            node[leaf] = ev.data
    else:
        sub = dict(node.get(leaf) or {})
        for k, v in (ev.data or {}).items():
            if v is None:
                sub.pop(k, None)
            else:
                sub[k] = v
        node[leaf] = sub
    return root


class Rtdb:
    def __init__(
        self, base_url: str, token: TokenFn, *, transport: httpx.AsyncBaseTransport | None = None
    ):
        self.base = base_url.rstrip("/")
        self._token = token
        self._client = httpx.AsyncClient(timeout=httpx.Timeout(10.0), transport=transport)
        self._stream_client = httpx.AsyncClient(
            timeout=httpx.Timeout(10.0, read=90.0), transport=transport
        )

    def _url(self, path: str) -> str:
        return f"{self.base}/{path.strip('/')}.json"

    async def _call(
        self, method: str, path: str, body: Any = None, *, retry_auth: bool = True
    ) -> Any:
        token = await self._token(False)
        r = await self._client.request(
            method,
            self._url(path),
            params={"auth": token},
            content=None if body is None else json.dumps(body),
        )
        if r.status_code == 401 and retry_auth:
            await self._token(True)
            return await self._call(method, path, body, retry_auth=False)
        if r.status_code >= 400:
            try:
                msg = r.json().get("error", r.text)
            except ValueError:
                msg = r.text
            raise RtdbError(r.status_code, str(msg)[:200])
        return r.json() if r.content else None

    async def get(self, path: str) -> Any:
        return await self._call("GET", path)

    async def put(self, path: str, value: Any) -> Any:
        return await self._call("PUT", path, value)

    async def patch(self, path: str, value: dict[str, Any]) -> Any:
        return await self._call("PATCH", path, value)

    async def delete(self, path: str) -> None:
        await self._call("DELETE", path)

    async def stream_once(self, path: str) -> AsyncIterator[StreamEvent]:
        """One streaming connection. Raises StreamEnded on cancel / auth_revoked."""
        token = await self._token(False)
        async with aconnect_sse(
            self._stream_client,
            "GET",
            self._url(path),
            params={"auth": token},
            headers={"Accept": "text/event-stream"},
        ) as source:
            if source.response.status_code == 401:
                await self._token(True)
                raise StreamEnded("unauthorised")
            if source.response.status_code >= 400:
                raise RtdbError(source.response.status_code, "stream refused")
            async for sse in source.aiter_sse():
                if sse.event in ("put", "patch"):
                    payload = json.loads(sse.data)
                    yield StreamEvent(sse.event, payload.get("path", "/"), payload.get("data"))
                elif sse.event == "keep-alive":
                    continue
                elif sse.event == "auth_revoked":
                    await self._token(True)
                    raise StreamEnded("auth_revoked")
                elif sse.event == "cancel":
                    raise StreamEnded("cancel")

    async def listen(
        self,
        path: str,
        on_value: Callable[[Any], Awaitable[None]],
        *,
        on_connect: Callable[[], Awaitable[None]] | None = None,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ) -> None:
        """Keep a stream open forever, folding events into a value and calling `on_value`."""
        backoff = 1.0
        while True:
            value: Any = None
            try:
                first = True
                async for ev in self.stream_once(path):
                    if first and on_connect:
                        await on_connect()
                    first = False
                    value = apply_event(value, ev)
                    backoff = 1.0
                    await on_value(value)
            except asyncio.CancelledError:
                raise
            except Exception as e:  # network, auth, server: reconnect
                log.warning("Stream %s ended: %s; reconnecting in %.0f s", path, e, backoff)
            await sleep(backoff)
            backoff = min(30.0, backoff * 2)

    async def aclose(self) -> None:
        await self._client.aclose()
        await self._stream_client.aclose()
