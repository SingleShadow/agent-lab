"""Export a run result as a standalone HTML card for the portfolio homepage.

Usage: python export-card.py <run-id-json-file> <output.html>
The JSON file can be the `result` event payload from the JSONL runner.
"""
from __future__ import annotations

import argparse
import json
from html import escape
from pathlib import Path

TEMPLATE = """<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Agent Lab · {flow}</title>
<style>
  body {{ margin:0; padding:24px; background:#0b0f14; color:#e6edf3;
         font-family:'Segoe UI','Microsoft YaHei',system-ui,sans-serif; }}
  .card {{ max-width:840px; margin:0 auto; border:1px solid #223042; border-radius:14px; overflow:hidden; }}
  .head {{ padding:18px 22px; border-bottom:1px solid #223042; background:#111820; }}
  .head h1 {{ margin:0; font-size:17px; }}
  .head p {{ margin:6px 0 0; color:#7d8da0; font-size:12px; }}
  .step {{ padding:14px 22px; border-bottom:1px solid #17202b; }}
  .step-name {{ color:#5eead4; font-size:13px; margin-bottom:8px; }}
  .step-out {{ margin:0; white-space:pre-wrap; color:#c8d3de; font-size:13px; line-height:1.7; }}
  .final {{ padding:18px 22px; background:rgba(94,234,212,0.06); }}
  .final-label {{ color:#7dd3fc; font-size:12px; margin-bottom:8px; }}
  .final pre {{ margin:0; white-space:pre-wrap; line-height:1.7; }}
  .foot {{ padding:12px 22px; color:#7d8da0; font-size:11px; text-align:right; }}
</style></head><body>
<div class="card">
  <div class="head"><h1>{flow}</h1><p>输入：{input}</p></div>
  {steps}
  <div class="final"><div class="final-label">最终结果</div><pre>{output}</pre></div>
  <div class="foot">Agent Lab · LangGraph workflow</div>
</div>
</body></html>
"""


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("result_json")
    parser.add_argument("output_html")
    args = parser.parse_args()

    result = json.loads(Path(args.result_json).read_text(encoding="utf-8"))
    if "payload" in result:
        result = result["payload"]

    steps_html = ""
    for step_id, output in result.get("outputs", {}).items():
        steps_html += (
            '<div class="step"><div class="step-name">' + escape(step_id) + '</div>'
            '<pre class="step-out">' + escape(output) + '</pre></div>'
        )

    html = TEMPLATE.format(
        flow=escape(result.get("flow", "workflow")),
        input=escape(result.get("input", "")),
        steps=steps_html,
        output=escape(result.get("output", "")),
    )
    Path(args.output_html).write_text(html, encoding="utf-8")
    print(f"[export] {args.output_html} ({len(html)} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
