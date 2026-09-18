import { randomUUID } from 'node:crypto';
import type { Store } from './store.js';
import type { Employee } from './types.js';
import { employeeSchema } from './schema.js';
export class TargetError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function writeTarget(store: Store, runId: string, recordId: string, employee: Employee) {
  const data = employeeSchema.parse(employee);
  const run = store.get(runId);
  const expected = run?.records.find((r) => r.id === recordId);
  if (
    !run ||
    run.status !== 'delivering' ||
    !expected ||
    expected.state === 'excluded' ||
    JSON.stringify(expected.data) !== JSON.stringify(employee)
  )
    throw new TargetError(409, 'No authorized delivery for this run and payload.');
  const key = `${runId}:${recordId}`;
  const priorReceipt = store.db.prepare('SELECT * FROM receipts WHERE key=?').get(key);
  if (priorReceipt) {
    if (priorReceipt.rolled_back)
      throw new TargetError(
        409,
        'This delivery has already been rolled back. Create a new migration.',
      );
    return {
      employeeId: data.employee_id,
      version: priorReceipt.written_version,
      idempotent: true,
      before: priorReceipt.previous
        ? JSON.parse(JSON.parse(String(priorReceipt.previous)).data)
        : null,
      after: data,
    };
  }
  const attempt =
    Number(store.db.prepare('SELECT count FROM attempts WHERE key=?').get(key)?.count || 0) + 1;
  store.db
    .prepare(
      'INSERT INTO attempts VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET count=excluded.count',
    )
    .run(key, attempt);
  if (run.demo && data.employee_id === 'EMP-010' && attempt === 1)
    throw new TargetError(503, 'Simulated temporary target outage. Retry this record to recover.');
  const existing = store.db.prepare('SELECT * FROM employees WHERE id=?').get(data.employee_id);
  const collision = store.db
    .prepare("SELECT id FROM employees WHERE json_extract(data, '$.email')=? AND id<>?")
    .get(data.email, data.employee_id);
  if (collision)
    throw new TargetError(
      409,
      `Target email already belongs to ${collision.id}. Review the source and create a corrected migration.`,
    );
  const version = randomUUID();
  store.db.exec('BEGIN IMMEDIATE');
  try {
    store.db
      .prepare('INSERT INTO receipts VALUES (?, ?, ?, ?, ?, 0)')
      .run(key, runId, data.employee_id, existing ? JSON.stringify(existing) : null, version);
    store.db
      .prepare(
        'INSERT INTO employees VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, version=excluded.version, owner=excluded.owner',
      )
      .run(data.employee_id, JSON.stringify(data), version, runId);
    store.db.exec('COMMIT');
  } catch (error) {
    store.db.exec('ROLLBACK');
    throw error;
  }
  return {
    employeeId: data.employee_id,
    version,
    idempotent: false,
    before: existing ? JSON.parse(String(existing.data)) : null,
    after: data,
  };
}
export function rollbackTarget(store: Store, runId: string, recordId: string) {
  const run = store.get(runId);
  if (!run || run.status !== 'rolling_back')
    throw new TargetError(409, 'This run is not authorized for rollback.');
  const key = `${runId}:${recordId}`;
  const receipt = store.db
    .prepare('SELECT * FROM receipts WHERE key=? AND run_id=?')
    .get(key, runId);
  if (!receipt) return { restored: false, message: 'No write receipt; target was not changed.' };
  if (receipt.rolled_back) return { restored: true, idempotent: true };
  const current = store.db.prepare('SELECT * FROM employees WHERE id=?').get(receipt.employee_id!);
  if (!current || current.version !== receipt.written_version || current.owner !== runId)
    throw new TargetError(
      409,
      'Target changed after this migration. Rollback refused to preserve later work.',
    );
  // A prior owner may itself have been rolled back while a newer version was present.
  const previous = receipt.previous ? JSON.parse(String(receipt.previous)) : null;
  store.db.exec('BEGIN IMMEDIATE');
  try {
    if (previous)
      store.db
        .prepare('UPDATE employees SET data=?, version=?, owner=? WHERE id=?')
        .run(previous.data, previous.version, previous.owner, receipt.employee_id!);
    else store.db.prepare('DELETE FROM employees WHERE id=?').run(receipt.employee_id!);
    store.db.prepare('UPDATE receipts SET rolled_back=1 WHERE key=?').run(key);
    store.db.exec('COMMIT');
  } catch (error) {
    store.db.exec('ROLLBACK');
    throw error;
  }
  return { restored: true, previous: previous ? JSON.parse(previous.data) : null };
}
