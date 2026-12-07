import os
from pathlib import Path

# Base workspace path
BASE_DIR = Path(__file__).resolve().parent.parent.parent

INPUT_DIR = BASE_DIR / "input"
OUTPUT_DIR = BASE_DIR / "output"
PROJECTS_DIR = BASE_DIR / "projects"
ASSETS_DIR = BASE_DIR / "assets" / "leadux-stickers"
REMOTION_DIR = BASE_DIR / "remotion"
VENV_PYTHON = BASE_DIR / ".venv" / "bin" / "python"
AUTO_EDITOR_BIN = BASE_DIR / ".venv" / "bin" / "auto-editor"

# Video standards
TARGET_WIDTH = 1080
TARGET_HEIGHT = 1920
TARGET_FPS = 30
VIDEO_CODEC = "libx264"
AUDIO_CODEC = "aac"
AUDIO_SAMPLE_RATE = 48000
TARGET_LUFS = -14.0

# Safe Area constraints (LeadUX Motion Standard)
SAFE_AREA = {
    "left": 72,
    "right": 72,
    "top": 150,
    "bottom": 220
}

# Auto-Editor defaults
DEFAULT_SILENCE_THRESHOLD = 0.04
DEFAULT_CUT_MARGIN = "0.2s,0.2s"

# Brand colors
COLORS = {
    "graphite": "#0B0F17",
    "off_white": "#F6F6F2",
    "brand_green": "#15935D",
    "signal_red": "#DC2626",
    "gold": "#F59E0B",
    "text_dark": "#121824",
    "text_light": "#FFFFFF"
}

# Available semantic stickers
AVAILABLE_STICKERS = {
    "arrow": {
        "png": ASSETS_DIR / "arrow_trend.png",
        "svg": ASSETS_DIR / "arrow_trend.svg"
    },
    "shield": {
        "png": ASSETS_DIR / "shield_guard.png",
        "svg": ASSETS_DIR / "shield_guard.svg"
    },
    "warning": {
        "png": ASSETS_DIR / "stamp_warning.png",
        "svg": ASSETS_DIR / "stamp_warning.svg"
    },
    "verified": {
        "png": ASSETS_DIR / "check_verified.png",
        "svg": ASSETS_DIR / "check_verified.svg"
    },
    "rocket": {
        "png": ASSETS_DIR / "rocket_boost.png",
        "svg": ASSETS_DIR / "rocket_boost.svg"
    },
    "step_1": {
        "png": ASSETS_DIR / "badge_step_01.png",
        "svg": None
    },
    "step_2": {
        "png": ASSETS_DIR / "badge_step_02.png",
        "svg": None
    },
    "step_3": {
        "png": ASSETS_DIR / "badge_step_03.png",
        "svg": None
    },
    "website_3d": {
        "png": ASSETS_DIR / "sticker_website_3d.png",
        "svg": None
    },
    "automation_3d": {
        "png": ASSETS_DIR / "sticker_automation_3d.png",
        "svg": None
    },
    "lock_3d": {
        "png": ASSETS_DIR / "sticker_lock_3d.png",
        "svg": None
    }
}
