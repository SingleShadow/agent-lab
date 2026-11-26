import { useEffect, useState } from 'react';
import { api, streamRun, type Flow, type FlowEvent, type Run, type Step } from './api/client';
import { FlowEditor } from './components/FlowEditor';
import { RunPanel } from './components/RunPanel';
import { RunHistory } from './components/RunHistory';

type Tab = 'run' | 'flows' | 'history';

export function App() {
  const [tab, setTab] = useState<Tab>('run');
  const [flows, setFlows] = useState<Flow[]>([]);
  const [selected, setSelected] = useState('');
  const [input, setInput] = useState('');
  const [events, setEvents] = useState<FlowEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [runs, setRuns] = useState<Run[]>([]);
  const [error, setError] = useState('');

  const refreshFlows = () => api.listFlows().then((r) => {
    setFlows(r.items);
    setSelected((cur) => cur || r.items[0]?.id || '');
  }).catch((e) => setError(e.message));

  const refreshRuns = () => api.listRuns().then((r) => setRuns(r.items)).catch((e) => setError(e.message));

  useEffect(() => { refreshFlows(); refreshRuns(); }, []);

  const start = async () => {
    if (!selected || !input.trim()) return;
    setRunning(true);
    setEvents([]);
    setError('');
    try {
      await streamRun(selected, input, (e) => setEvents((prev) => [...prev, e]));
      await refreshRuns();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRunning(false);
    }
  };

  const saveFlow = async (flow: { id: string; name: string; description: string; steps: Step[] }) => {
    await api.saveFlow(flow);
    await refreshFlows();
    setSelected(flow.id);
    setTab('run');
  };

  const flow = flows.find((f) => f.id === selected);
  const done = events.find((e) => e.event === 'result');

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo">◇</span>
          <div>
            <div className="brand-name">Agent Lab</div>
            <div className="brand-sub">LangGraph 工作流实验站</div>
          </div>
        </div>
        <nav>
          <button className={tab === 'run' ? 'active' : ''} onClick={() => setTab('run')}>运行</button>
          <button className={tab === 'flows' ? 'active' : ''} onClick={() => setTab('flows')}>流程</button>
          <button className={tab === 'history' ? 'active' : ''} onClick={() => { setTab('history'); refreshRuns(); }}>历史</button>
        </nav>
      </header>

      {error && <div className="error-banner">{error}</div>}

      <main>
        {tab === 'run' && (
          <div className="run-layout">
            <section className="panel input-panel">
              <h2>发起运行</h2>
              <label>选择流程</label>
              <select value={selected} onChange={(e) => setSelected(e.target.value)}>
                {flows.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.id})</option>)}
              </select>
              {flow?.description && <p className="hint">{flow.description}</p>}
              <label>输入内容</label>
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="输入一句话创意、一段研报正文，或一个问题…"
                rows={6}
              />
              <button className="primary" onClick={start} disabled={running || !input.trim()}>
                {running ? '运行中…' : '运行流程'}
              </button>
              <div className="note">
                默认使用离线 mock，无需 API key。配置模型环境变量后自动切换为真实 LLM。
              </div>
            </section>

            <section className="panel output-panel">
              <h2>执行过程</h2>
              <RunPanel events={events} done={done} running={running} />
            </section>
          </div>
        )}

        {tab === 'flows' && (
          <FlowEditor flows={flows} onSave={saveFlow} onDelete={async (id) => { await api.deleteFlow(id); await refreshFlows(); }} />
        )}

        {tab === 'history' && <RunHistory runs={runs} onOpen={async (id) => {
          const run = await api.getRun(id);
          setTab('run');
          setSelected(run.flow_id);
          setInput(run.input);
          setEvents([
            ...run.steps?.flatMap((s) => [
              { event: 'step_start', step: s.step_id, name: s.name } as FlowEvent,
              { event: 'step_done', step: s.step_id, name: s.name, output: s.output, source: s.source } as FlowEvent,
            ]) || [],
            { event: 'result', payload: { output: run.output, outputs: {} } } as FlowEvent,
          ]);
        }} />}
      </main>
    </div>
  );
}
