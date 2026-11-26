/**
 * Agent Lab gateway — Node 22 built-in http + child_process, zero dependencies.
 *
 * Routes:
 *   GET  /api/health
 *   GET  /api/flows
 *   POST /api/flows          { id, name, steps }
 *   DELETE /api/flows/:id
 *   GET  /api/runs
 *   GET  /api/runs/:id
 *   POST /api/runs           { flowId, input }  -> SSE stream of step events
 */
const http = require('node:http');
const { URL } = require('node:url');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const store = require('./db.cjs');
const TEMPLATES = require('../engine/templates.json');

const PORT = Number(process.env.PORT || 8788);
const PYTHON = process.env.PYTHON || 'python3';
const ENGINE_DIR = path.join(__dirname, '..');
const CORS = 'http://localhost:5173';

store.seedFlows(Object.values(TEMPLATES));

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': CORS,
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); }
      catch (e) { reject(e); }
    });
  });
}

function sseHeaders(res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
    'Access-Control-Allow-Origin': CORS,
  });
}

function sseSend(res, event) {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

function runFlowStream(req, res, body) {
  const flow = store.getFlow(body.flowId);
  if (!flow) return json(res, 404, { error: `flow '${body.flowId}' not found` });
  if (typeof body.input !== 'string' || !body.input.trim()) {
    return json(res, 400, { error: 'input is required' });
  }

  const runId = randomUUID();
  store.createRun(runId, flow.id, body.input);
  sseHeaders(res);
  sseSend(res, { event: 'run_started', runId, flow: flow.id });

  const child = spawn(PYTHON, ['-m', 'engine.runner', '--stdin'], { cwd: ENGINE_DIR });
  child.stdin.write(JSON.stringify({ flow: flow.definition, input: body.input }));
  child.stdin.end();

  let buffer = '';
  let seq = 0;
  child.stdout.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      let event;
      try { event = JSON.parse(line); } catch { continue; }
      if (event.event === 'step_done') {
        store.addStep(runId, event, seq++);
      } else if (event.event === 'result') {
        store.updateRun(runId, {
          output: event.payload.output,
          status: 'done',
          source: event.payload.source || '',
        });
      }
      sseSend(res, { ...event, runId });
    }
  });

  child.stderr.on('data', (chunk) => {
    process.stderr.write(`[engine] ${chunk}`);
  });

  child.on('error', (err) => {
    store.updateRun(runId, { status: 'error', output: err.message });
    sseSend(res, { event: 'error', runId, message: err.message });
    res.end();
  });

  child.on('close', (code) => {
    if (code !== 0) {
      store.updateRun(runId, { status: 'error' });
      sseSend(res, { event: 'error', runId, message: `engine exited with ${code}` });
    }
    sseSend(res, { event: 'stream_end', runId });
    res.end();
  });

  req.on('close', () => {
    if (!child.killed) child.kill();
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;

  if (req.method === 'OPTIONS') return json(res, 204, {});

  if (p === '/api/health' && req.method === 'GET') {
    return json(res, 200, { status: 'ok', service: 'agent-lab-gateway' });
  }

  if (p === '/api/flows' && req.method === 'GET') {
    return json(res, 200, { items: store.listFlows() });
  }

  if (p === '/api/flows' && req.method === 'POST') {
    try {
      const body = await readBody(req);
      if (!body.id || !Array.isArray(body.steps) || !body.steps.length) {
        return json(res, 400, { error: 'id and steps[] are required' });
      }
      return json(res, 200, store.saveFlow(body));
    } catch (e) {
      return json(res, 400, { error: e.message });
    }
  }

  if (p.startsWith('/api/flows/') && req.method === 'DELETE') {
    const id = decodeURIComponent(p.slice('/api/flows/'.length));
    return json(res, 200, { deleted: store.deleteFlow(id) });
  }

  if (p === '/api/runs' && req.method === 'GET') {
    return json(res, 200, { items: store.listRuns() });
  }

  if (p === '/api/runs' && req.method === 'POST') {
    try { return runFlowStream(req, res, await readBody(req)); }
    catch (e) { return json(res, 400, { error: e.message }); }
  }

  const runMatch = p.match(/^\/api\/runs\/([^/]+)$/);
  if (runMatch && req.method === 'GET') {
    const run = store.getRun(decodeURIComponent(runMatch[1]));
    return run ? json(res, 200, run) : json(res, 404, { error: 'run not found' });
  }

  return json(res, 404, { error: 'not found' });
});

server.listen(PORT, () => {
  console.log(`[gateway] http://localhost:${PORT} (node ${process.version})`);
});
