# Agent Lab

把 LangGraph 工作流做成可视化编排 + 可运行结果的实验站。也是学习 LangChain / LangGraph 的作品集项目。

## 状态

- [x] M1 Python 引擎单体（3 节点流程 + 逐步事件 + 离线 mock）
- [x] M2 Node 网关与 SQLite（flows CRUD + runs + SSE）
- [x] M3 React 界面（运行 / 流程编辑 / 历史回放）
- [x] M4 Java 研报工具节点 + 结果卡片导出

## 架构

```
浏览器(React)  →  Node 22 网关(http + node:sqlite)  →  Python 引擎(LangGraph)
                  ←  SSE 逐步日志                    ←  step events
                                                      →  LLM / 工具
```

## M1 运行

无需 API key，先用离线 mock 跑通链路：

```bash
python3 smoke.py
python3 -m engine.cli report-summary "某公司营收增长18%"
python3 -m engine.cli novel-outline "一个修仙世界的快递员送错包裹"
python3 -m engine.cli family-qa "我家里有几口人？"
```

三个预置流程：`report-summary`（研报摘要）、`novel-outline`（网文大纲）、`family-qa`（家庭档案问答）。

## 接入真实模型

复制 `.env.example` 为 `.env`，或用环境变量：

```bash
export AGENT_LAB_LLM_BASE="https://api.deepseek.com/v1"
export AGENT_LAB_LLM_KEY="sk-..."
export AGENT_LAB_LLM_MODEL="deepseek-chat"
python3 -m engine.cli report-summary "..."
```

兼容任意 OpenAI 协议端点（DeepSeek / 通义 / 本地 Ollama）。未配置时自动降级为离线 mock，链路照常跑通。

## 全栈启动

```bash
# 终端 1：网关
node gateway/server.cjs              # http://localhost:8788

# 终端 2：Java 研报工具（report-with-data 流程依赖它；其他流程不需要）
cd tools/java && javac ReportTool.java && java ReportTool   # http://localhost:8790

# 终端 3：前端
npm run dev                          # http://localhost:5173
```

网关冒烟：`node gateway/smoke.cjs`（需网关已启动）。

## M4：Java 工具节点与卡片导出

`report-with-data` 流程第一步调用 Java `ReportTool`（JDK 内置 HttpServer，零依赖），
返回结构化研报事实，再交给后续 LLM 步骤生成摘要。`AGENT_LAB_REPORT_TOOL` 可改工具地址。

导出可嵌入主页的结果卡片：

```bash
python3 -m engine.runner report-summary "某主题" | tail -1 > /tmp/result.json
python3 export-card.py /tmp/result.json public/demo-card.html
```

## 已安装的流程模板

| ID | 名称 | 步骤 |
|---|---|---|
| `report-summary` | 研报摘要 | 提取 → 摘要 → 合规自检 |
| `novel-outline` | 网文大纲 | 创意 → 大纲 → 人物 |
| `family-qa` | 家庭档案问答 | 拆解 → 回答 → 核对 |
| `report-with-data` | 研报摘要（工具增强） | Java 工具 → 提取 → 摘要 → 自检 |

## 技术说明

- Python 3.13，`langgraph` 可选；未安装时自动使用同构的顺序执行器，事件格式一致。
- 当前环境 pip 安装 langgraph 受网络限制未成功；M1–M4 全部在 fallback 模式下验证通过。装好后引擎自动切换到真实 LangGraph，无需改代码：
  ```bash
  pip install langgraph
  python3 smoke.py   # 应显示 langgraph=yes
  ```
- LLM 适配器仅用标准库 `urllib.request`，无第三方依赖。
- 每步发出 `step_start` / `step_done` 事件，网关直接转成 SSE。
- 存储用 Node 22 内置 `node:sqlite`，落 `data/agent-lab.db`。
