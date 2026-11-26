/**
 * M2 smoke test — assumes gateway is running on PORT (default 8788).
 * Verifies health, flows, SSE stream, run history and detail.
 */
const BASE = process.env.BASE || 'http://localhost:8788';

async function getJSON(path) {
  const res = await fetch(BASE + path);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

async function main() {
  const health = await getJSON('/api/health');
  if (health.status !== 'ok') throw new Error('health failed');

  const { items: flows } = await getJSON('/api/flows');
  if (!flows.length) throw new Error('no flows seeded');
  console.log(`[ok] health + ${flows.length} flows`);

  const res = await fetch(BASE + '/api/runs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ flowId: 'report-summary', input: '冒烟测试输入：营收增长 10%' }),
  });
  if (!res.ok) throw new Error(`stream: ${res.status}`);
  const text = await res.text();
  const events = text.split('\n\n').filter((l) => l.includes('data: ')).map((l) => JSON.parse(l.slice(l.indexOf('data: ') + 6)));
  const kinds = events.map((e) => e.event);
  for (const required of ['run_started', 'step_start', 'step_done', 'result', 'stream_end']) {
    if (!kinds.includes(required)) throw new Error(`missing event ${required}`);
  }
  const runId = events[0].runId;
  console.log(`[ok] SSE stream: ${events.length} events, runId=${runId}`);

  const { items: runs } = await getJSON('/api/runs');
  if (!runs.some((r) => r.id === runId && r.status === 'done')) throw new Error('run not persisted');
  console.log(`[ok] run history: ${runs.length} runs`);

  const detail = await getJSON('/api/runs/' + runId);
  if (!detail.steps || detail.steps.length !== 3) throw new Error('step detail missing');
  console.log(`[ok] run detail: ${detail.steps.length} steps persisted`);

  console.log('[smoke] all passed');
}

main().catch((e) => { console.error('[smoke] FAILED', e.message); process.exit(1); });
