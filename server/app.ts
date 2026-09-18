import express from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { Store } from './store.js';
import { parseFile, MAX_ROWS } from './ingest.js';
import { audit, mapSources, reconcile, resolveCase } from './engine.js';
import { fields, type Run, type Source } from './types.js';
import { descriptions } from './schema.js';
import { modelState } from './model.js';
import { writeTarget, rollbackTarget, TargetError } from './target.js';
const decisionSchema = z
  .object({
    action: z.enum(['correct', 'approve', 'exclude', 'ignore']),
    value: z.string().max(2000).optional(),
  })
  .strict();
export function createApp(store: Store, targetUrl: () => string) {
  const app = express();
  app.disable('x-powered-by');
  // Local prototype: block cross-origin mutation through browser forms/fetch.
  app.use((req, res, next) => {
    const origin = req.get('origin');
    if (origin) {
      try {
        const host = new URL(origin).hostname;
        if (!['localhost', '127.0.0.1', '[::1]'].includes(host))
          return res.status(403).json({ error: 'Only local workspace origins are accepted.' });
      } catch {
        return res.status(403).json({ error: 'Invalid origin.' });
      }
    }
    next();
  });
  app.use(express.json({ limit: '1mb' }));
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024, files: 10, fields: 1 },
  });
  const locks = new Set<string>();
  const requireRun = (id: string) => {
    const run = store.get(id);
    if (!run) throw new TargetError(404, 'Migration not found.');
    return run;
  };
  async function delivery(run: Run) {
    if (run.cases.length) throw new Error('Resolve all review cases before delivery.');
    run.status = 'delivering';
    store.save(run);
    for (const row of run.records.filter((r) => ['ready', 'failed'].includes(r.state))) {
      row.attempts++;
      try {
        const response = await fetch(`${targetUrl()}/api/mock/employees`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ runId: run.id, recordId: row.id, employee: row.data }),
          signal: AbortSignal.timeout(10000),
        });
        const body = (await response.json()) as {
          error?: string;
          before?: unknown;
          after?: unknown;
        };
        if (!response.ok)
          throw new Error(`HTTP ${response.status}: ${body.error || response.statusText}`);
        row.state = 'delivered';
        delete row.error;
        audit(
          run,
          'Employee delivered',
          `${row.data.full_name} → mock target. Attempt ${row.attempts}; idempotent write receipt saved.`,
          { kind: 'integration', recordId: row.id, before: body.before, after: body.after },
        );
      } catch (error) {
        row.state = 'failed';
        row.error = error instanceof Error ? error.message : 'Delivery failed';
        audit(run, 'Delivery needs retry', `${row.data.full_name}: ${row.error}`, {
          kind: 'integration',
          recordId: row.id,
        });
      }
      store.save(run);
    }
    run.status = run.records.some((r) => r.state === 'failed') ? 'partial' : 'completed';
    audit(
      run,
      run.status === 'completed' ? 'Migration complete' : 'Migration partially delivered',
      `${run.records.filter((r) => r.state === 'delivered').length} delivered; ${run.records.filter((r) => r.state === 'failed').length} failed; ${run.records.filter((r) => r.state === 'excluded').length} excluded.`,
    );
    store.save(run);
  }
  function schedule(id: string, work: (run: Run) => Promise<void>) {
    if (locks.has(id))
      throw new TargetError(409, 'The agent is already working on this migration.');
    locks.add(id);
    setImmediate(() => {
      void (async () => {
        const run = requireRun(id);
        try {
          await work(run);
        } catch (e) {
          run.status = 'error';
          run.error = e instanceof Error ? e.message : 'Unexpected error';
          audit(run, 'Agent stopped', run.error, { kind: 'system' });
          store.save(run);
        } finally {
          locks.delete(id);
        }
      })();
    });
  }
  async function processRun(run: Run) {
    run.status = 'mapping';
    store.save(run);
    await mapSources(run);
    run.status = 'processing';
    store.save(run);
    reconcile(run);
    audit(
      run,
      run.cases.length ? 'Waiting for your context' : 'Validation passed',
      run.cases.length
        ? `${run.cases.length} cases need a human decision. Safe changes are already applied. Delivery is paused.`
        : 'All remaining records are valid. Starting autonomous delivery.',
    );
    store.save(run);
    if (!run.cases.length) await delivery(run);
  }
  function createRun(sources: Source[], demo = false) {
    if (
      !sources.length ||
      sources.length > 20 ||
      sources.reduce((n, s) => n + s.rows.length, 0) > MAX_ROWS
    )
      throw new TargetError(
        400,
        `Upload 1–20 nonempty sources, at most ${MAX_ROWS} rows per migration.`,
      );
    const now = new Date().toISOString();
    const run: Run = {
      id: randomUUID(),
      name: demo
        ? 'Acme · Employee migration'
        : `${sources[0].name.replace(/\.[^.]+$/, '')} · Migration`,
      createdAt: now,
      updatedAt: now,
      status: 'queued',
      sources,
      mappings: [],
      records: [],
      cases: [],
      decisions: {},
      excludedSources: [],
      events: [],
      modelMode: 'Pending',
      demo,
    };
    audit(
      run,
      'Source files received',
      `${sources.length} sources · ${sources.reduce((sum, s) => sum + s.rows.length, 0)} rows. Original values and row numbers retained.`,
    );
    store.save(run);
    schedule(run.id, processRun);
    return run;
  }
  app.get('/api/health', (_req, res) => res.json({ ok: true, model: modelState }));
  app.get('/api/schema', (_req, res) =>
    res.json({
      fields: fields.map((field) => ({
        field,
        description: descriptions[field],
        required: ['employee_id', 'full_name', 'email'].includes(field),
      })),
    }),
  );
  app.get('/api/runs', (_req, res) =>
    res.json(
      store.list().map((r) => ({
        id: r.id,
        name: r.name,
        status: r.status,
        createdAt: r.createdAt,
        records: r.records.length,
      })),
    ),
  );
  app.get('/api/runs/:id', (req, res) => res.json(requireRun(req.params.id)));
  app.post('/api/runs', upload.array('files', 10), async (req, res) => {
    try {
      const files = req.files as Express.Multer.File[];
      if (!files?.length) throw new Error('Choose at least one CSV or .xlsx file.');
      const sources: Source[] = [];
      for (const file of files) sources.push(...(await parseFile(file.originalname, file.buffer)));
      res.status(202).json(createRun(sources));
    } catch (e) {
      throw new TargetError(400, e instanceof Error ? e.message : 'Unable to parse files.');
    }
  });
  app.post('/api/demo', async (_req, res) => {
    const sources: Source[] = [];
    for (const file of ['people-export.csv', 'directory-export.csv'])
      sources.push(...(await parseFile(file, await readFile(resolve('samples', file)))));
    res.status(202).json(createRun(sources, true));
  });
  app.post('/api/runs/:id/resolve', (req, res) => {
    if (locks.has(req.params.id))
      throw new TargetError(409, 'The agent is still working. Please wait.');
    const body = z
      .object({ caseId: z.string(), decision: decisionSchema })
      .strict()
      .parse(req.body);
    const run = requireRun(req.params.id);
    try {
      resolveCase(run, body.caseId, { ...body.decision, at: new Date().toISOString() });
    } catch (e) {
      throw new TargetError(400, e instanceof Error ? e.message : 'Invalid decision.');
    }
    store.save(run);
    if (!run.cases.length) schedule(run.id, delivery);
    res.json(run);
  });
  app.post('/api/runs/:id/retry', (req, res) => {
    const run = requireRun(req.params.id);
    if (run.status !== 'partial')
      throw new TargetError(409, 'Only a migration with failed deliveries can be retried.');
    schedule(run.id, delivery);
    res.status(202).json({ ok: true });
  });
  app.post('/api/runs/:id/resume', (req, res) => {
    const run = requireRun(req.params.id);
    if (run.status !== 'error')
      throw new TargetError(409, 'Only interrupted migrations can be resumed.');
    if (run.records.some((r) => r.attempts > 0)) schedule(run.id, delivery);
    else schedule(run.id, processRun);
    res.status(202).json({ ok: true });
  });
  app.post('/api/runs/:id/rollback', (req, res) => {
    const run = requireRun(req.params.id);
    if (!['completed', 'partial', 'rollback_conflict'].includes(run.status))
      throw new TargetError(409, 'Only a delivered migration can be rolled back.');
    schedule(run.id, async (run) => {
      run.status = 'rolling_back';
      store.save(run);
      // Include uncertain failed writes: a response can be lost after the target commits.
      for (const row of run.records.filter((r) =>
        ['delivered', 'failed', 'rollback_conflict'].includes(r.state),
      )) {
        try {
          const response = await fetch(`${targetUrl()}/api/mock/rollback`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ runId: run.id, recordId: row.id }),
            signal: AbortSignal.timeout(10000),
          });
          const body = (await response.json()) as { error?: string };
          if (!response.ok) throw new Error(body.error || 'Rollback failed');
          row.state = 'rolled_back';
          delete row.error;
          audit(
            run,
            'Target change rolled back',
            `${row.data.full_name}: previous state restored, or no write was made.`,
            { kind: 'integration', recordId: row.id, after: body },
          );
        } catch (e) {
          row.state = 'rollback_conflict';
          row.error = e instanceof Error ? e.message : 'Rollback failed';
          audit(run, 'Rollback could not complete', `${row.data.full_name}: ${row.error}`, {
            kind: 'integration',
            recordId: row.id,
          });
        }
        store.save(run);
      }
      run.status = run.records.some((r) => r.state === 'rollback_conflict')
        ? 'rollback_conflict'
        : 'rolled_back';
      store.save(run);
    });
    res.status(202).json({ ok: true });
  });
  app.get('/api/runs/:id/audit', (req, res) => {
    const run = requireRun(req.params.id);
    res.attachment(`relay-${run.id}-audit.json`).json({
      runId: run.id,
      name: run.name,
      status: run.status,
      modelMode: run.modelMode,
      events: run.events,
      decisions: run.decisions,
      mappings: run.mappings,
    });
  });
  app.get('/api/runs/:id/export', (req, res) => {
    const run = requireRun(req.params.id);
    const escape = (v: string) => `"${(/^[=+@\-\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
    const csv = [
      fields.join(','),
      ...run.records
        .filter((r) => !['review', 'excluded'].includes(r.state))
        .map((r) => fields.map((f) => escape(r.data[f] || '')).join(',')),
    ].join('\r\n');
    res.attachment(`relay-${run.id}-cleaned.csv`).type('text/csv').send(csv);
  });
  app.get('/api/mock/employees', (_req, res) =>
    res.json(
      store.db
        .prepare('SELECT * FROM employees')
        .all()
        .map((r) => ({ ...JSON.parse(String(r.data)), version: r.version, owner: r.owner })),
    ),
  );
  app.post('/api/mock/employees', (req, res) => {
    const body = z
      .object({
        runId: z.string(),
        recordId: z.string(),
        employee: z.record(z.string(), z.string()),
      })
      .strict()
      .parse(req.body);
    res.json(writeTarget(store, body.runId, body.recordId, body.employee));
  });
  app.post('/api/mock/rollback', (req, res) => {
    const body = z.object({ runId: z.string(), recordId: z.string() }).strict().parse(req.body);
    res.json(rollbackTarget(store, body.runId, body.recordId));
  });
  app.use(express.static(resolve('dist')));
  app.get('/{*path}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Endpoint not found.' });
    res.sendFile(resolve('dist/index.html'), (error) => {
      if (error) next(error);
    });
  });
  app.use(
    (error: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      const status =
        error instanceof TargetError
          ? error.status
          : error instanceof z.ZodError || error instanceof multer.MulterError
            ? 400
            : 500;
      res.status(status).json({
        error:
          error instanceof z.ZodError
            ? error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
            : error.message,
      });
    },
  );
  function recover() {
    for (const run of store.list())
      if (['queued', 'mapping', 'processing', 'delivering', 'rolling_back'].includes(run.status)) {
        run.error =
          'The server restarted during processing. Resume delivery safely using idempotency, or retry rollback if restoration was interrupted.';
        run.status = run.status === 'rolling_back' ? 'rollback_conflict' : 'error';
        audit(run, 'Interrupted work recovered', run.error, { kind: 'system' });
        store.save(run);
      }
  }
  return { app, recover };
}
