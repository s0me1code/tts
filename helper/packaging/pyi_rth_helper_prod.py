"""PyInstaller runtime hook: packaged builds are always prod channel."""

import os

os.environ.setdefault("HELPER_CHANNEL", "prod")
