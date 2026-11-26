import type { Run } from '../api/client';

interface Props {
  runs: Run[];
  onOpen: (id: string) => void;
}

export function RunHistory({ runs, onOpen }: Props) {
  if (!runs.length) return <div className="panel"><div className="empty">还没有运行记录。去「运行」页执行一次流程吧。</div></div>;

  return (
    <section className="panel">
      <h2>运行历史</h2>
      <div className="history-list">
        {runs.map((r) => (
          <button className="history-item" key={r.id} onClick={() => onOpen(r.id)}>
            <div className="history-top">
              <span className="badge">{r.flow_name || r.flow_id}</span>
              <span className={`status ${r.status}`}>{r.status}</span>
              <span className="dim mono">{r.created_at}</span>
            </div>
            <div className="history-input">{r.input}</div>
            <div className="history-output mono">{r.output.slice(0, 100)}{r.output.length > 100 ? '…' : ''}</div>
          </button>
        ))}
      </div>
    </section>
  );
}
