"""JSONL event runner for the Node gateway.

Two modes:
  python -m engine.runner <flow-id> <input>
  python -m engine.runner --stdin          reads {"flow": {...}, "input": "..."}

Emits one JSON object per line: step events then a final `result` line.
Only JSON goes to stdout.
"""
from __future__ import annotations

import argparse
import json
import sys

from .graph import run_flow
from .templates import get_template


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("flow", nargs="?")
    parser.add_argument("input", nargs="?")
    parser.add_argument("--stdin", action="store_true")
    args = parser.parse_args()

    if args.stdin:
        payload = json.loads(sys.stdin.read())
        flow = payload["flow"]
        user_input = payload["input"]
    else:
        flow = get_template(args.flow)
        user_input = args.input
        if not flow:
            print(json.dumps({"event": "error", "message": f"unknown flow {args.flow}"}))
            return 2

    def emit(event: dict) -> None:
        sys.stdout.write(json.dumps(event, ensure_ascii=False) + "\n")
        sys.stdout.flush()

    result = run_flow(flow, user_input, sink=emit)
    emit({"event": "result", "payload": result})
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
