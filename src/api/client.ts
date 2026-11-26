export interface Step {
  id: string;
  name: string;
  system: string;
  prompt: string;
}

export interface Flow {
  id: string;
  name: string;
  description: string;
  definition?: { steps: Step[] };
  builtin?: number;
}

export interface Run {
  id: string;
  flow_id: string;
  flow_name?: string;
  input: string;
  output: string;
  status: string;
  source: string;
  created_at: string;
  steps?: { step_id: string; name: string; output: string; source: string; seq: number }[];
}

export interface FlowEvent {
  event: string;
  runId?: string;
  flow?: string;
  mode?: string;
  online?: boolean;
  step?: string;
  name?: string;
  output?: string;
  source?: string;
  steps?: number;
  message?: string;
  payload?: { output: string; outputs: Record<string, string> };
}

const BASE = '';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init);
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

export const api = {
  listFlows: () => request<{ items: Flow[] }>('/api/flows'),
  listRuns: () => request<{ items: Run[] }>('/api/runs'),
  getRun: (id: string) => request<Run>(`/api/runs/${encodeURIComponent(id)}`),
  saveFlow: (flow: { id: string; name: string; description: string; steps: Step[] }) =>
    request<Flow>('/api/flows', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(flow),
    }),
  deleteFlow: (id: string) =>
    request<{ deleted: boolean }>(`/api/flows/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export function streamRun(
  flowId: string,
  input: string,
  onEvent: (e: FlowEvent) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    fetch('/api/runs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ flowId, input }),
    }).then(async (res) => {
      if (!res.ok || !res.body) {
        reject(new Error(`stream failed: ${res.status}`));
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';
        for (const part of parts) {
          const line = part.split('\n').find((l) => l.startsWith('data: '));
          if (!line) continue;
          try {
            const event = JSON.parse(line.slice(6)) as FlowEvent;
            onEvent(event);
          } catch { /* ignore malformed */ }
        }
      }
      resolve();
    }).catch(reject);
  });
}
