from pact_agent.rtdb import StreamEvent, apply_event


def test_put_at_root_replaces():
    assert apply_event({"a": 1}, StreamEvent("put", "/", {"b": 2})) == {"b": 2}


def test_put_at_child_and_delete():
    v = apply_event({"a": 1}, StreamEvent("put", "/x/y", 5))
    assert v == {"a": 1, "x": {"y": 5}}
    assert apply_event(v, StreamEvent("put", "/a", None)) == {"x": {"y": 5}}


def test_patch_merges():
    v = apply_event(
        {"autoCorrect": True, "heartbeatMs": 2000}, StreamEvent("patch", "/", {"heartbeatMs": 3000})
    )
    assert v == {"autoCorrect": True, "heartbeatMs": 3000}


def test_put_null_root_clears():
    assert apply_event({"id": "x"}, StreamEvent("put", "/", None)) is None
