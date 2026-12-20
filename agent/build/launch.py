"""PyInstaller entry point (keeps pact_agent importable as a package)."""

from pact_agent.main import main

if __name__ == "__main__":
    main()
