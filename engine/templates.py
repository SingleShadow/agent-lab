"""Preset workflow templates.

Single source of truth is templates.json (shared with the Node gateway).
"""
from __future__ import annotations

import json
from pathlib import Path

_JSON_PATH = Path(__file__).with_name("templates.json")
with _JSON_PATH.open("r", encoding="utf-8") as _f:
    TEMPLATES: dict[str, dict] = json.load(_f)


def get_template(flow_id: str) -> dict | None:
    return TEMPLATES.get(flow_id)
