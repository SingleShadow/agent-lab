import { useState } from 'react';
import type { Flow, Step } from '../api/client';

interface Props {
  flows: Flow[];
  onSave: (flow: { id: string; name: string; description: string; steps: Step[] }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const emptyStep = (): Step => ({
  id: `step-${Date.now().toString(36)}`,
  name: '新步骤',
  system: '你是一个助手。',
  prompt: '{input}',
});

export function FlowEditor({ flows, onSave, onDelete }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [steps, setSteps] = useState<Step[]>([emptyStep()]);
  const [saving, setSaving] = useState(false);

  const load = (flow: Flow) => {
    setEditing(flow.id);
    setId(flow.id);
    setName(flow.name);
    setDescription(flow.description || '');
    setSteps(flow.definition?.steps?.map((s) => ({ ...s })) || [emptyStep()]);
  };

  const newFlow = () => {
    setEditing('__new__');
    setId('');
    setName('');
    setDescription('');
    setSteps([emptyStep()]);
  };

  const patchStep = (index: number, key: keyof Step, value: string) => {
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, [key]: value } : s)));
  };

  const submit = async () => {
    if (!id.trim() || !name.trim()) return;
    setSaving(true);
    try {
      await onSave({ id: id.trim(), name: name.trim(), description: description.trim(), steps });
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flow-layout">
      <section className="panel">
        <h2>流程列表</h2>
        <button className="ghost" onClick={newFlow}>+ 新建流程</button>
        <div className="flow-list">
          {flows.map((f) => (
            <div className={`flow-item ${editing === f.id ? 'selected' : ''}`} key={f.id}>
              <button className="flow-item-main" onClick={() => load(f)}>
                <div className="flow-item-name">{f.name}</div>
                <div className="mono dim">{f.id} {f.builtin ? '· 内置' : ''}</div>
              </button>
              {!f.builtin && (
                <button className="icon-btn" title="删除" onClick={() => onDelete(f.id)}>×</button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="panel editor-panel">
        <h2>{editing ? '编辑流程' : '选择或新建流程'}</h2>
        {!editing ? (
          <div className="empty">从左侧选择一个流程编辑，或点击「新建流程」。</div>
        ) : (
          <>
            <div className="form-row">
              <div>
                <label>流程 ID</label>
                <input value={id} onChange={(e) => setId(e.target.value)} placeholder="my-flow" disabled={flows.find((f) => f.id === editing)?.builtin === 1} />
              </div>
              <div>
                <label>名称</label>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="我的流程" />
              </div>
            </div>
            <label>描述</label>
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="这个流程做什么" />

            <div className="steps-head">
              <label>步骤（按顺序执行）</label>
              <button className="ghost" onClick={() => setSteps((p) => [...p, emptyStep()])}>+ 加一步</button>
            </div>

            {steps.map((s, i) => (
              <div className="step-card" key={i}>
                <div className="step-card-head">
                  <span className="step-index">{i + 1}</span>
                  <input value={s.name} onChange={(e) => patchStep(i, 'name', e.target.value)} placeholder="步骤名称" />
                  <button className="icon-btn" disabled={steps.length === 1} onClick={() => setSteps((p) => p.filter((_, j) => j !== i))}>×</button>
                </div>
                <label>System prompt</label>
                <textarea value={s.system} onChange={(e) => patchStep(i, 'system', e.target.value)} rows={2} />
                <label>User prompt（可用 {'{input}'} 和 {'{prev}'}）</label>
                <textarea value={s.prompt} onChange={(e) => patchStep(i, 'prompt', e.target.value)} rows={2} />
              </div>
            ))}

            <button className="primary" onClick={submit} disabled={saving || !id.trim() || !name.trim()}>
              {saving ? '保存中…' : '保存流程'}
            </button>
          </>
        )}
      </section>
    </div>
  );
}
