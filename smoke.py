"""M1 smoke test: run all three preset flows, assert step events and outputs."""
from __future__ import annotations

import sys

from engine.graph import HAS_LANGGRAPH, run_flow
from engine.templates import TEMPLATES

SAMPLES = {
    "report-summary": "某公司 2026 年三季度营收同比增长 18%，毛利率提升至 42%，但经营现金流同比下降 5%。研究结论：盈利质量改善，需关注回款节奏。",
    "novel-outline": "一个修仙世界的快递员，送错包裹后卷入宗门纷争。",
    "family-qa": "我家里有几口人？",
    "report-with-data": "华泰证券",
}


def main() -> int:
    print(f"[smoke] langgraph={'yes' if HAS_LANGGRAPH else 'no (fallback)'}")
    for flow_id, flow in TEMPLATES.items():
        events: list[dict] = []
        result = run_flow(flow, SAMPLES[flow_id], sink=events.append)
        assert events[0]["event"] == "run_start", events
        starts = [e for e in events if e["event"] == "step_start"]
        dones = [e for e in events if e["event"] == "step_done"]
        assert len(starts) == len(flow["steps"]), (flow_id, starts)
        assert len(dones) == len(flow["steps"]), (flow_id, dones)
        assert events[-1]["event"] == "run_done", events
        assert result["output"], flow_id
        assert len(result["outputs"]) == len(flow["steps"]), flow_id
        print(f"[ok] {flow_id}: {len(dones)} steps, output {len(result['output'])} chars")
    print("[smoke] all passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
