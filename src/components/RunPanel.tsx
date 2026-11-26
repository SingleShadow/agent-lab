import type { FlowEvent } from '../api/client';

interface Props {
  events: FlowEvent[];
  done?: FlowEvent;
  running: boolean;
}

export function RunPanel({ events, done, running }: Props) {
  if (!events.length) {
    return <div className="empty">选择流程并输入内容，点击「运行流程」后这里会逐步显示执行过程。</div>;
  }

  const steps = events.filter((e) => e.event === 'step_done');
  const active = events.find((e) => e.event === 'step_start' && !steps.some((s) => s.step === e.step));

  return (
    <div className="run-panel">
      {events.map((e, i) => {
        if (e.event === 'run_start') {
          return (
            <div className="meta-line" key={i}>
              <span className="badge">{e.mode}</span>
              <span>{e.online ? 'LLM 在线' : '离线 mock'}</span>
              <span>{e.flow}</span>
            </div>
          );
        }
        if (e.event === 'step_start') {
          const finished = steps.some((s) => s.step === e.step);
          return (
            <div className={`step-head ${!finished && running ? 'active' : ''}`} key={i}>
              <span className="step-dot" />
              <span>{e.name}</span>
              <span className="mono dim">{e.step}</span>
            </div>
          );
        }
        if (e.event === 'step_done') {
          return (
            <pre className="step-output" key={i}>{e.output}</pre>
          );
        }
        if (e.event === 'error') {
          return <div className="error-banner" key={i}>{e.message}</div>;
        }
        return null;
      })}

      {active && running && <div className="spinner">正在执行：{active.name}…</div>}

      {done && (
        <div className="final">
          <div className="final-label">最终结果</div>
          <pre>{done.payload?.output}</pre>
        </div>
      )}
    </div>
  );
}
