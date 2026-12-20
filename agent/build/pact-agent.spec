# PyInstaller spec for the projector agent.
#
# Build (from agent/):
#   python -m pact_agent.icon build/pact.ico
#   python -m PyInstaller build/pact-agent.spec --noconfirm
# Output: agent/dist/ScreensPactAgent.exe
#
# build/config.json (public Firebase web config + controller URL) is written by
# .github/workflows/agent-release.yml. Without it the exe reads PACT_* env vars.
#
# The binary is unsigned, so Windows SmartScreen warns on first run (README).

# ruff: noqa
from pathlib import Path

here = Path(SPECPATH)
root = here.parent

# Icon artwork rendered by scripts/make-icons.mjs; pact_agent.icon loads it at runtime.
datas = [(str(root / "pact_agent" / "assets"), "pact_agent/assets")]
config = here / "config.json"
if config.is_file():
    datas.append((str(config), "."))
else:
    print("  NOTE: build/config.json is absent: this build needs PACT_* environment variables.")

icon = here / "pact.ico"

a = Analysis(
    [str(here / "launch.py")],
    pathex=[str(root)],
    binaries=[],
    datas=datas,
    hiddenimports=[
        # keyring and pystray pick their backends at runtime, invisible to the import graph.
        "keyring.backends.Windows",
        "win32ctypes.core",
        "pystray._win32",
        "tkinter",
        "tkinter.filedialog",
        "tkinter.messagebox",
    ],
    hookspath=[],
    runtime_hooks=[],
    excludes=["pytest", "jsonschema", "matplotlib", "numpy"],
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name="ScreensPactAgent",
    debug=False,
    strip=False,
    upx=False,
    runtime_tmpdir=None,
    # A tray app: no console window. Fatal errors show a message box.
    console=False,
    icon=str(icon) if icon.is_file() else None,
)
