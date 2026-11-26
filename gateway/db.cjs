/**
 * SQLite storage for flows / runs / steps.
 * Node 22 built-in `node:sqlite`, zero third-party dependencies.
 */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'agent-lab.db'));
db.exec('PRAGMA journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS flows (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT DEFAULT '',
    definition TEXT NOT NULL,
    builtin INTEGER DEFAULT 0,
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY,
    flow_id TEXT NOT NULL,
    input TEXT NOT NULL,
    output TEXT DEFAULT '',
    status TEXT DEFAULT 'running',
    source TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS steps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id TEXT NOT NULL,
    step_id TEXT NOT NULL,
    name TEXT NOT NULL,
    output TEXT DEFAULT '',
    source TEXT DEFAULT '',
    seq INTEGER DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_steps_run ON steps(run_id, seq);
`);

const seedFlow = db.prepare(`
  INSERT INTO flows (id, name, description, definition, builtin)
  VALUES (?, ?, ?, ?, 1)
  ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    description = excluded.description,
    definition = excluded.definition
`);

function seedFlows(templates) {
  for (const t of templates) {
    seedFlow.run(t.id, t.name, t.description, JSON.stringify(t));
  }
}

function listFlows() {
  return db.prepare('SELECT id, name, description, builtin, updated_at FROM flows ORDER BY builtin DESC, updated_at DESC').all();
}

function getFlow(id) {
  const row = db.prepare('SELECT * FROM flows WHERE id = ?').get(id);
  return row ? { ...row, definition: JSON.parse(row.definition) } : null;
}

function saveFlow(definition) {
  db.prepare(`
    INSERT INTO flows (id, name, description, definition, builtin)
    VALUES (?, ?, ?, ?, 0)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      description = excluded.description,
      definition = excluded.definition,
      builtin = 0,
      updated_at = datetime('now')
  `).run(definition.id, definition.name, definition.description || '', JSON.stringify(definition));
  return getFlow(definition.id);
}

function deleteFlow(id) {
  return db.prepare('DELETE FROM flows WHERE id = ? AND builtin = 0').run(id).changes > 0;
}

function createRun(id, flowId, input) {
  db.prepare('INSERT INTO runs (id, flow_id, input) VALUES (?, ?, ?)').run(id, flowId, input);
}

function updateRun(id, { output, status, source }) {
  const sets = [];
  const vals = [];
  if (output !== undefined) { sets.push('output = ?'); vals.push(output); }
  if (status !== undefined) { sets.push('status = ?'); vals.push(status); }
  if (source !== undefined) { sets.push('source = ?'); vals.push(source); }
  if (sets.length) {
    vals.push(id);
    db.prepare(`UPDATE runs SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
  }
}

function addStep(runId, step, seq) {
  db.prepare('INSERT INTO steps (run_id, step_id, name, output, source, seq) VALUES (?, ?, ?, ?, ?, ?)')
    .run(runId, step.id || step.step, step.name || '', step.output || '', step.source || '', seq);
}

function listRuns(limit = 50) {
  return db.prepare(`
    SELECT r.*, f.name AS flow_name FROM runs r
    LEFT JOIN flows f ON f.id = r.flow_id
    ORDER BY r.created_at DESC, r.rowid DESC LIMIT ?
  `).all(limit);
}

function getRun(id) {
  const run = db.prepare(`
    SELECT r.*, f.name AS flow_name FROM runs r
    LEFT JOIN flows f ON f.id = r.flow_id
    WHERE r.id = ?
  `).get(id);
  if (!run) return null;
  run.steps = db.prepare('SELECT step_id, name, output, source, seq FROM steps WHERE run_id = ? ORDER BY seq').all(id);
  return run;
}

module.exports = {
  db, seedFlows,
  listFlows, getFlow, saveFlow, deleteFlow,
  createRun, updateRun, addStep, listRuns, getRun,
};
