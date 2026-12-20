"""The Python protocol must agree with packages/protocol/schema.json."""

import pytest
from jsonschema import Draft202012Validator
from referencing import Registry, Resource

from pact_agent import protocol as p


def validator(schema: dict, definition: str) -> Draft202012Validator:
    resource = Resource.from_contents(schema)
    registry = Registry().with_resource(schema["$id"], resource)
    return Draft202012Validator({"$ref": f"{schema['$id']}#/$defs/{definition}"}, registry=registry)


def test_enums_match_schema(schema):
    defs = schema["$defs"]
    assert list(p.COMMAND_TYPES) == defs["commandType"]["enum"]
    assert list(p.ACK_STATUSES) == defs["ack"]["properties"]["status"]["enum"]
    assert list(p.DEVICE_KINDS) == defs["presenceEntry"]["properties"]["kind"]["enum"]


def test_settings_defaults_are_valid(schema):
    validator(schema, "settings").validate(dict(p.DEFAULT_SETTINGS))


def test_offset_limits_match_schema(schema):
    offset = schema["$defs"]["agentInfo"]["properties"]["userOffsetMs"]
    assert offset["minimum"] == p.USER_OFFSET_MIN_MS
    assert offset["maximum"] == p.USER_OFFSET_MAX_MS


BASE = {"id": "c1", "executeAt": 2.0, "issuedBy": "a", "issuedFrom": "d", "issuedAt": 1.0}


@pytest.mark.parametrize(
    "extra",
    [
        {"type": "play", "positionMs": 1000},
        {"type": "nudge", "positionMs": 1000, "deltaMs": -10000},
        {"type": "set_subtitle", "trackId": p.TRACK_OFF, "target": "b"},
        {"type": "set_audio", "trackId": p.TRACK_ENGLISH},
        {"type": "set_rate", "rate": p.CATCH_UP_RATE},
    ],
)
def test_agent_understands_valid_commands(schema, extra):
    cmd = {**BASE, **extra}
    validator(schema, "command").validate(cmd)
    assert cmd["type"] in p.COMMAND_TYPES


def test_schema_rejects_bad_command(schema):
    v = validator(schema, "command")
    assert not v.is_valid({**BASE, "type": "play"})  # missing positionMs
    assert not v.is_valid({**BASE, "type": "rewind", "positionMs": 1})


def test_ack_and_state_shapes(schema):
    validator(schema, "ack").validate({"commandId": "c1", "status": "done", "at": 1})
    validator(schema, "playbackState").validate(
        {"positionMs": 0, "playing": False, "rate": 1, "reportedAt": 1}
    )


def test_path_helper():
    assert p.path("state", "uid1") == "pact/state/uid1"
