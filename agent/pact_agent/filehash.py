"""Same-file fingerprint: size + SHA-256 of the first and last 4 MiB + duration."""

from __future__ import annotations

import hashlib
from pathlib import Path

from pact_agent.protocol import FINGERPRINT_CHUNK_BYTES


def fingerprint(path: str | Path, duration_ms: float, chunk: int = FINGERPRINT_CHUNK_BYTES) -> str:
    p = Path(path)
    size = p.stat().st_size
    h = hashlib.sha256()
    with p.open("rb") as f:
        h.update(f.read(chunk))
        if size > chunk:
            f.seek(max(chunk, size - chunk))
            h.update(f.read(chunk))
    # Round duration to whole seconds: two copies of one release can differ by a few ms.
    return f"{size}-{h.hexdigest()[:32]}-{round(duration_ms / 1000)}"
