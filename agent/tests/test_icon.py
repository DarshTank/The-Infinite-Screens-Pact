from PIL import Image

from pact_agent.icon import BREAK, draw_icon, save_ico


def test_tray_icon_carries_a_state_dot():
    img = draw_icon(64, "error")
    assert img.size == (64, 64)
    # The dot sits in the bottom-right corner.
    assert img.getpixel((64 - 12, 64 - 12))[:3] == BREAK[:3]


def test_plain_icon_has_no_dot_and_scales():
    assert draw_icon(32, dot=False).size == (32, 32)
    assert draw_icon(512, dot=False).size == (512, 512)


def test_ico_holds_every_size(tmp_path):
    out = tmp_path / "pact.ico"
    save_ico(str(out))
    with Image.open(out) as ico:
        assert {(16, 16), (32, 32), (48, 48), (256, 256)} <= set(ico.info["sizes"])
