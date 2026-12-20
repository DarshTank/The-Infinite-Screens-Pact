"""Public runtime configuration: Firebase web config and the controller URL.

The release build bakes these into config.json next to the code (see
.github/workflows/agent-release.yml). They are public values: no secrets ship
in the exe. For development, set PACT_* environment variables instead.
"""

from __future__ import annotations

import json
import os
import sys
from dataclasses import dataclass
from pathlib import Path

APP_ID = "infinite-screens-pact"
APP_NAME = "The Infinite Screens Pact"
EXE_NAME = "ScreensPactAgent"


@dataclass(frozen=True)
class Config:
    api_key: str
    database_url: str
    project_id: str
    controller_url: str

    @property
    def db(self) -> str:
        return self.database_url.rstrip("/")


def _bundle_dir() -> Path:
    # PyInstaller one-file builds unpack to sys._MEIPASS.
    return Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))


def load_config() -> Config:
    data: dict[str, str] = {}
    for candidate in (_bundle_dir() / "config.json", Path(__file__).with_name("config.json")):
        if candidate.is_file():
            data = json.loads(candidate.read_text(encoding="utf-8"))
            break
    env = os.environ.get

    def pick(key: str, env_key: str, default: str = "") -> str:
        return env(env_key) or data.get(key) or default

    cfg = Config(
        api_key=pick("apiKey", "PACT_FIREBASE_API_KEY"),
        database_url=pick("databaseURL", "PACT_FIREBASE_DATABASE_URL"),
        project_id=pick("projectId", "PACT_FIREBASE_PROJECT_ID"),
        controller_url=pick("controllerUrl", "PACT_CONTROLLER_URL", "http://localhost:3000").rstrip(
            "/"
        ),
    )
    missing = [k for k, v in vars(cfg).items() if not v]
    if missing:
        raise RuntimeError(
            "Missing agent configuration: "
            + ", ".join(missing)
            + ". Set PACT_FIREBASE_API_KEY, PACT_FIREBASE_DATABASE_URL, PACT_FIREBASE_PROJECT_ID"
            " and PACT_CONTROLLER_URL, or build with config.json."
        )
    return cfg
