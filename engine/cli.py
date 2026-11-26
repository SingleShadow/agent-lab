"""CLI entry: python -m engine.cli <flow-id> <input>"""
from __future__ import annotations

import argparse
import json

from .graph import HAS_LANGGRAPH, run_flow
from .models import is_online
from .templates import TEMPLATES, get_template


def main() -> None:
    parser = argparse.ArgumentParser(description="Agent Lab workflow runner")
    parser.add_argument("flow", help=f"flow id: {', '.join(TEMPLATES)}")
    parser.add_argument("input", nargs="?", help="input text (or stdin)")
    parser.add_argument("--json", action="store_true", help="print full JSON result")
    args = parser.parse_args()

    flow = get_template(args.flow)
    if not flow:
        parser.error(f"unknown flow '{args.flow}'. Choose from: {', '.join(TEMPLATES)}")
    text = args.input
    if not text:
        import sys
        text = sys.stdin.read().strip()
    if not text:
        parser.error("input text is required (argument or stdin)")

    def on_event(event: dict) -> None:
        if args.json:
            return
        if event["event"] == "run_start":
            print(f"[run] flow={event['flow']} mode={event['mode']} online={event['online']}")
        elif event["event"] == "step_start":
            print(f"\n> {event['name']} ({event['step']})")
        elif event["event"] == "step_done":
            print(f"  [{event['source']}] {event['output']}")

    result = run_flow(flow, text, sink=on_event)
    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        print(f"\n=== final output ===\n{result['output']}")


if __name__ == "__main__":
    main()
