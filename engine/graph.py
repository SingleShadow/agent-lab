"""LangGraph execution engine with a zero-dependency fallback.

Real mode uses langgraph StateGraph; fallback runs the same steps sequentially.
Both emit identical step events so M2 can stream them over SSE unchanged.
"""
from __future__ import annotations

import json
import os
import urllib.parse
import urllib.request
from typing import Any, Callable

from .models import call_llm, is_online

try:
    from langgraph.graph import END, START, StateGraph

    HAS_LANGGRAPH = True
except ImportError:
    HAS_LANGGRAPH = False


EventSink = Callable[[dict], None]


def _emit(sink: EventSink | None, payload: dict) -> None:
    if sink:
        sink(payload)


def _call_tool(name: str, argument: str) -> str:
    """Call an external tool node. Currently supports the Java report tool."""
    if name != "report":
        return f"[tool '{name}' not available]"
    base = os.environ.get("AGENT_LAB_REPORT_TOOL", "http://localhost:8790").rstrip("/")
    url = f"{base}/api/report?topic={urllib.parse.quote(argument)}"
    with urllib.request.urlopen(url, timeout=15) as resp:
        data = json.loads(resp.read())
    facts = data.get("facts", [])
    lines = [f"- {f['metric']}: {f['value']}" for f in facts]
    return "工具返回事实（" + data.get("asOf", "") + "）：\n" + "\n".join(lines)


def _run_step(step: dict, state: dict, sink: EventSink | None) -> str:
    """Execute one step and emit start/done events."""
    _emit(sink, {"event": "step_start", "step": step["id"], "name": step["name"]})
    prompt = step["prompt"].format(
        input=state["input"],
        prev=state.get("last_output", ""),
    )
    if step.get("tool"):
        text, source = _call_tool(step["tool"], state["input"]), "tool"
    else:
        text, source = call_llm(step["system"], prompt)
    _emit(sink, {
        "event": "step_done",
        "step": step["id"],
        "name": step["name"],
        "output": text,
        "source": source,
    })
    return text


def _node_fn(step: dict, sink: EventSink | None):
    def node(state: dict) -> dict:
        text = _run_step(step, state, sink)
        return {"last_output": text, "outputs": {**state["outputs"], step["id"]: text}}
    return node


def run_flow(flow: dict, user_input: str, sink: EventSink | None = None) -> dict:
    """Run a flow definition. Returns final output, all step outputs and trace."""
    steps = flow["steps"]
    initial: dict[str, Any] = {"input": user_input, "last_output": "", "outputs": {}}
    _emit(sink, {"event": "run_start", "flow": flow["id"], "mode": "langgraph" if HAS_LANGGRAPH else "fallback", "online": is_online()})

    if HAS_LANGGRAPH:
        builder = StateGraph(dict)
        for step in steps:
            builder.add_node(step["id"], _node_fn(step, sink))
        builder.add_edge(START, steps[0]["id"])
        for a, b in zip(steps, steps[1:]):
            builder.add_edge(a["id"], b["id"])
        builder.add_edge(steps[-1]["id"], END)
        graph = builder.compile()
        final = graph.invoke(initial)
        outputs = final["outputs"]
    else:
        state = dict(initial)
        for step in steps:
            state.update(_node_fn(step, sink)(state))
        outputs = state["outputs"]

    _emit(sink, {"event": "run_done", "flow": flow["id"], "steps": len(steps)})
    return {
        "flow": flow["id"],
        "input": user_input,
        "output": outputs[steps[-1]["id"]],
        "outputs": outputs,
        "steps": len(steps),
    }
