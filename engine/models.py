"""OpenAI-compatible LLM adapter with offline mock fallback.

Zero extra dependencies: urllib.request only.
Env: AGENT_LAB_LLM_BASE / AGENT_LAB_LLM_KEY / AGENT_LAB_LLM_MODEL
"""
from __future__ import annotations

import json
import os
import urllib.request


def llm_config() -> dict:
    return {
        "base": os.environ.get("AGENT_LAB_LLM_BASE", "").rstrip("/"),
        "key": os.environ.get("AGENT_LAB_LLM_KEY", ""),
        "model": os.environ.get("AGENT_LAB_LLM_MODEL", "deepseek-chat"),
    }


def is_online() -> bool:
    cfg = llm_config()
    return bool(cfg["base"] and cfg["key"])


def call_llm(system: str, user: str) -> tuple[str, str]:
    """Return (text, source). source is 'llm' or 'mock'."""
    cfg = llm_config()
    if not cfg["base"] or not cfg["key"]:
        return mock_answer(system, user), "mock"
    payload = json.dumps({
        "model": cfg["model"],
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": 0.7,
    }).encode("utf-8")
    req = urllib.request.Request(
        f"{cfg['base']}/chat/completions",
        data=payload,
        headers={
            "Authorization": f"Bearer {cfg['key']}",
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read())
    return data["choices"][0]["message"]["content"], "llm"


def mock_answer(system: str, user: str) -> str:
    """Deterministic offline answer so the pipeline is testable without keys."""
    import re

    content = user.strip().replace("\n", " ")
    # Strip step scaffolding like "研报正文：" / "上一步结果：" / "摘要：" so
    # chained steps don't keep wrapping the previous step's whole output.
    content = re.sub(r"^(上一步结果|摘要|信息点|回答草稿|研报正文|基于以下[^\n：]*)[：:]?\s*", "", content)
    content = re.sub(r"\s*原始问题[：:]\s*", " / 问题：", content)
    if len(content) > 60:
        content = content[:60] + "…"

    if "大纲" in system or "outline" in system.lower():
        return (
            "【离线大纲示例】\n"
            "1. 开端：设定冲突与主角的日常\n"
            "2. 发展：三段递进事件，每段留一个钩子\n"
            "3. 高潮：核心矛盾正面解决\n"
            f"输入主题：{content}"
        )
    if "合规" in system or "核对" in system or "检查" in system:
        return "【离线自检】未发现明显夸大表述；建议人工确认数据来源与时间口径。"
    if "摘要" in system or "summary" in system.lower():
        return f"【离线摘要】围绕「{content}」提炼三点核心结论，省略细节，保留可验证事实。"
    if "人物" in system:
        return "【离线人物】主角：明确目标与弱点；对手：与主角价值观冲突；配角：推动关键转折。"
    if "拆解" in system:
        return f"【离线拆解】信息点：身份、时间、对象、约束；回答需只依据已知信息。问题：{content}"
    if "问答" in system or "助手" in system:
        return f"【离线回答】依据已知信息回答「{content}」；缺失部分明确标注为待补充。"
    return f"【离线处理】已处理：{content}"
