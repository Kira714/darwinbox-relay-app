import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Run } from './types.js';
export class Store {
  db: DatabaseSync;
  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, updated_at TEXT NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS audit (id TEXT PRIMARY KEY, run_id TEXT NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS employees (id TEXT PRIMARY KEY, data TEXT NOT NULL, version TEXT NOT NULL, owner TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS receipts (key TEXT PRIMARY KEY, run_id TEXT NOT NULL, employee_id TEXT NOT NULL, previous TEXT, written_version TEXT NOT NULL, rolled_back INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL);`);
  }
  save(run: Run) {
    run.updatedAt = new Date().toISOString();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare(
          'INSERT INTO runs VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at, data=excluded.data',
        )
        .run(run.id, run.updatedAt, JSON.stringify(run));
      const stmt = this.db.prepare('INSERT OR IGNORE INTO audit VALUES (?, ?, ?)');
      for (const event of run.events) stmt.run(event.id, run.id, JSON.stringify(event));
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  get(id: string): Run | undefined {
    const row = this.db.prepare('SELECT data FROM runs WHERE id=?').get(id);
    return row ? JSON.parse(String(row.data)) : undefined;
  }
  list(): Run[] {
    return this.db
      .prepare('SELECT data FROM runs ORDER BY updated_at DESC')
      .all()
      .map((r) => JSON.parse(String(r.data)));
  }
  close() {
    this.db.close();
  }
}
