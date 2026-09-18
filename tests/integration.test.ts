import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../server/store.js';
import { createApp } from '../server/app.js';
import type { Run } from '../server/types.js';
async function setup() {
  const store = new Store(':memory:');
  let url = '';
  const { app } = createApp(store, () => url);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const api = async (path: string, body?: unknown, method = body ? 'POST' : 'GET') => {
    const r = await fetch(url + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: r.status, body: await r.json() };
  };
  const wait = async (id: string, states: string[]) => {
    for (let i = 0; i < 200; i++) {
      const run = store.get(id)!;
      if (states.includes(run.status)) return run;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error(`Timed out waiting for ${states}`);
  };
  const close = async () => {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
    store.close();
  };
  return { store, url, api, wait, close };
}
async function completeReviews(s: Awaited<ReturnType<typeof setup>>, id: string) {
  let run = await s.wait(id, ['review']);
  while (run.cases.length) {
    const c = run.cases[0];
    const value =
      c.kind === 'date'
        ? '2024-04-03'
        : c.kind === 'conflict'
          ? 'People'
          : 'aisha.khan@example.com';
    const result = await s.api(`/api/runs/${id}/resolve`, {
      caseId: c.id,
      decision: { action: 'correct', value },
    });
    assert.equal(result.status, 200);
    run = result.body;
  }
  return s.wait(id, ['completed', 'partial']);
}
test('end-to-end: safe review, per-record HTTP failures, idempotent retry, audit and rollback', async () => {
  const s = await setup();
  try {
    const created = await s.api('/api/demo', {});
    assert.equal(created.status, 202);
    const id = created.body.id;
    const awaiting = await s.wait(id, ['review']);
    assert.equal(awaiting.cases.length, 3);
    assert.equal((await s.api('/api/mock/employees')).body.length, 0);
    const invalid = await s.api(`/api/runs/${id}/resolve`, {
      caseId: awaiting.cases.find((c) => c.field === 'email')!.id,
      decision: { action: 'correct', value: 'not-an-email' },
    });
    assert.equal(invalid.status, 400);
    let run = await completeReviews(s, id);
    assert.equal(run.status, 'partial');
    assert.equal(run.records.filter((r) => r.state === 'delivered').length, 11);
    assert.equal(run.records.filter((r) => r.state === 'failed').length, 1);
    assert.match(run.records.find((r) => r.state === 'failed')!.error!, /503/);
    assert.equal((await s.api(`/api/runs/${id}/retry`, {})).status, 202);
    run = await s.wait(id, ['completed']);
    assert.equal((await s.api('/api/mock/employees')).body.length, 12);
    assert.equal(run.records.find((r) => r.data.employee_id === 'EMP-010')!.attempts, 2);
    assert.equal(run.records.find((r) => r.data.employee_id === 'EMP-001')!.attempts, 1);
    assert.equal((await s.api(`/api/runs/${id}/retry`, {})).status, 409);
    const audit = (await s.api(`/api/runs/${id}/audit`)).body;
    assert.equal(audit.events.filter((e: { kind: string }) => e.kind === 'human').length, 3);
    assert.equal((await s.api(`/api/runs/${id}/rollback`, {})).status, 202);
    run = await s.wait(id, ['rolled_back']);
    assert.equal((await s.api('/api/mock/employees')).body.length, 0);
    assert.ok(run.events.some((e) => e.title === 'Target change rolled back'));
  } finally {
    await s.close();
  }
});
test('later writes are preserved; rolling back newer run restores prior target state and enables older rollback', async () => {
  const s = await setup();
  try {
    const first = (await s.api('/api/demo', {})).body.id;
    await completeReviews(s, first);
    await s.api(`/api/runs/${first}/retry`, {});
    await s.wait(first, ['completed']);
    const second = (await s.api('/api/demo', {})).body.id;
    await completeReviews(s, second);
    await s.api(`/api/runs/${second}/retry`, {});
    await s.wait(second, ['completed']);
    await s.api(`/api/runs/${first}/rollback`, {});
    const blocked = await s.wait(first, ['rollback_conflict']);
    assert.ok(blocked.records.every((r) => r.state === 'rollback_conflict'));
    assert.equal((await s.api('/api/mock/employees')).body.length, 12);
    await s.api(`/api/runs/${second}/rollback`, {});
    await s.wait(second, ['rolled_back']);
    assert.ok(
      (await s.api('/api/mock/employees')).body.every((e: { owner: string }) => e.owner === first),
    );
    await s.api(`/api/runs/${first}/rollback`, {});
    await s.wait(first, ['rolled_back']);
    assert.equal((await s.api('/api/mock/employees')).body.length, 0);
  } finally {
    await s.close();
  }
});
test('untrusted API requests reject unknown fields, missing runs and cross-origin mutations', async () => {
  const s = await setup();
  try {
    assert.equal((await s.api('/api/runs/not-a-run')).status, 404);
    assert.equal(
      (
        await s.api('/api/mock/employees', {
          runId: 'fake',
          recordId: 'fake',
          employee: { employee_id: 'EMP-1', full_name: 'Someone', email: 'one@example.com' },
        })
      ).status,
      409,
    );
    const response = await fetch(s.url + '/api/demo', {
      method: 'POST',
      headers: { Origin: 'https://untrusted.example' },
    });
    assert.equal(response.status, 403);
    const form = new FormData();
    form.append(
      'files',
      new Blob(['Staff ID,Full Name,Email\nEMP-99,Jane Doe,jane@example.com']),
      'staff.csv',
    );
    const uploaded = await fetch(s.url + '/api/runs', { method: 'POST', body: form });
    assert.equal(uploaded.status, 202);
    const run = await s.wait(((await uploaded.json()) as Run).id, ['completed']);
    assert.equal(run.records.length, 1);
  } finally {
    await s.close();
  }
});
test('SQLite snapshots/audit survive restart; in-flight work is recovered visibly', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'relay-test-'));
  const path = join(dir, 'test.sqlite');
  try {
    const store = new Store(path);
    const now = new Date().toISOString();
    const run: Run = {
      id: 'persisted',
      name: 'Persistence',
      createdAt: now,
      updatedAt: now,
      status: 'delivering',
      sources: [],
      mappings: [],
      records: [],
      cases: [],
      decisions: { case1: { action: 'exclude', at: now } },
      excludedSources: [],
      events: [{ id: 'event1', at: now, kind: 'human', title: 'Decision', detail: 'Saved' }],
      modelMode: 'Rules',
      demo: false,
    };
    store.save(run);
    store.close();
    const reopened = new Store(path);
    const { recover } = createApp(reopened, () => '');
    recover();
    const loaded = reopened.get('persisted')!;
    assert.equal(loaded.status, 'error');
    assert.equal(loaded.decisions.case1.action, 'exclude');
    assert.ok(loaded.events.some((e) => e.id === 'event1'));
    assert.equal(reopened.db.prepare('SELECT COUNT(*) AS n FROM audit').get()!.n, 2);
    reopened.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test('lost write responses reuse the original receipt; rollback includes uncertain failed writes', async () => {
  const s = await setup();
  try {
    const form = new FormData();
    form.append(
      'files',
      new Blob(['Staff ID,Full Name,Email\nEMP-99,Jane Doe,jane@example.com']),
      'staff.csv',
    );
    const uploaded = await fetch(s.url + '/api/runs', { method: 'POST', body: form });
    let run = await s.wait(((await uploaded.json()) as Run).id, ['completed']);
    const row = run.records[0];
    const before = (await s.api('/api/mock/employees')).body[0];
    // Simulate a crash after the target committed but before the local outcome was saved.
    run.status = 'delivering';
    row.state = 'ready';
    s.store.save(run);
    const duplicate = await s.api('/api/mock/employees', {
      runId: run.id,
      recordId: row.id,
      employee: row.data,
    });
    assert.equal(duplicate.status, 200);
    assert.equal(duplicate.body.idempotent, true);
    assert.equal(duplicate.body.version, before.version);
    assert.equal((await s.api('/api/mock/employees')).body.length, 1);
    run.status = 'partial';
    row.state = 'failed';
    row.error = 'Response lost after commit';
    s.store.save(run);
    await s.api(`/api/runs/${run.id}/rollback`, {});
    run = await s.wait(run.id, ['rolled_back']);
    assert.equal((await s.api('/api/mock/employees')).body.length, 0);
    assert.equal(run.records[0].state, 'rolled_back');
  } finally {
    await s.close();
  }
});
