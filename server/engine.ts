import { randomUUID } from 'node:crypto';
import {
  fields,
  type Field,
  type Run,
  type ReviewCase,
  type Employee,
  type RecordRow,
  type AuditEvent,
  type Decision,
} from './types.js';
import { validDate, fieldError, errors } from './schema.js';
import { modelState, suggest } from './model.js';
const aliases: Record<Field, string[]> = {
  employee_id: [
    'employee id',
    'emp id',
    'staff id',
    'staff number',
    'personnel code',
    'employee code',
    'employee number',
  ],
  full_name: ['full name', 'employee name', 'legal name', 'name'],
  email: ['email', 'email address', 'work email', 'business email', 'corporate email'],
  department: ['department', 'dept', 'team', 'division', 'business unit'],
  job_title: ['job title', 'designation', 'position', 'role'],
  start_date: ['start date', 'hire date', 'joining date', 'date of joining', 'date joined', 'doj'],
  employment_status: ['employment status', 'employee status', 'status'],
};
export function audit(run: Run, title: string, detail: string, extra: Partial<AuditEvent> = {}) {
  const id = extra.id || randomUUID();
  if (run.events.some((e) => e.id === id)) return;
  run.events.push({ id, at: new Date().toISOString(), kind: 'agent', title, detail, ...extra });
}
function key(value: string) {
  return value.toLowerCase().replace(/[_-]/g, ' ').replace(/\s+/g, ' ').trim();
}
function iso(y: number, m: number, d: number) {
  const v = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return validDate(v) ? v : '';
}
export function normalize(
  field: Field,
  input: string,
): { value: string; options?: string[]; issue?: string } {
  const value = input.trim().replace(/\s+/g, ' ');
  if (!value) return { value };
  if (field === 'email') return { value: value.toLowerCase() };
  if (field === 'employment_status') {
    const statuses: Record<string, string> = {
      active: 'active',
      employed: 'active',
      inactive: 'inactive',
      terminated: 'inactive',
      'on leave': 'on_leave',
      on_leave: 'on_leave',
    };
    return { value: statuses[value.toLowerCase()] || value };
  }
  if (field === 'start_date') {
    if (validDate(value)) return { value };
    const ymd = value.match(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/);
    if (ymd) return { value: iso(+ymd[1], +ymd[2], +ymd[3]) || value };
    const numeric = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (numeric) {
      const [, a, b, y] = numeric;
      const options = [...new Set([iso(+y, +b, +a), iso(+y, +a, +b)].filter(Boolean))];
      if (options.length === 1) return { value: options[0] };
      if (options.length === 2)
        return {
          value,
          options,
          issue:
            'Both day/month and month/day are valid. The source does not establish a date convention.',
        };
    }
    return { value };
  }
  return { value };
}
function compatible(field: Field, values: string[]) {
  const populated = values.filter((v) => v.trim()).slice(0, 25);
  if (!populated.length) return false;
  // Identity/name/organizational semantics cannot be proven from generic text shapes.
  if (['full_name', 'department', 'job_title', 'employee_id'].includes(field)) return false;
  return populated.every((v) => !fieldError(field, normalize(field, v).value));
}
export async function mapSources(run: Run) {
  run.modelMode =
    modelState.status === 'ready'
      ? 'Policy rules · MiniLM available'
      : `Rules only · model ${modelState.status}`;
  for (const source of run.sources) {
    for (const column of source.headers) {
      const id = `${source.id}:${column}`;
      if (run.mappings.some((m) => m.id === id)) continue;
      const exact = fields.find((f) => aliases[f].includes(key(column)));
      const candidates = exact ? [] : await suggest(column);
      if (candidates.length) run.modelMode = 'Local MiniLM + policy rules';
      const best = candidates[0];
      const strong =
        best &&
        best.score >= 0.78 &&
        best.score - (candidates[1]?.score || 0) >= 0.18 &&
        compatible(
          best.field,
          source.rows.map((r) => r.values[column]),
        );
      const target = exact || (strong ? best.field : null);
      const collision =
        target && run.mappings.some((m) => m.sourceId === source.id && m.target === target);
      const applied = target && !collision;
      const reason = collision
        ? 'Another source column already maps to this field. Choose a different field or explicitly ignore this column.'
        : exact
          ? 'Recognized unambiguous employee-schema alias.'
          : strong
            ? 'Semantic similarity ≥ 0.78, candidate margin ≥ 0.18, and populated sample values pass type validation.'
            : 'No proven alias or sufficient semantic and value-shape evidence. Consultant decision required.';
      run.mappings.push({
        id,
        sourceId: source.id,
        column,
        target: applied ? target : null,
        method: applied ? (exact ? 'alias' : 'model') : 'pending',
        reason,
        candidates,
      });
      audit(
        run,
        applied ? 'Column mapped' : 'Mapping needs context',
        `${source.name}: “${column}” ${applied ? `→ ${target}` : 'is awaiting review'}. ${reason}`,
        { id: `map:${run.id}:${id}`, after: { target: applied ? target : null, candidates } },
      );
    }
  }
}
function rowKey(sourceId: string, line: number) {
  return `${sourceId}:${line}`;
}
function decisionValue(run: Run, id: string, fallback: string) {
  const d = run.decisions[id];
  return d && ['correct', 'approve'].includes(d.action) ? (d.value ?? fallback) : fallback;
}
export function reconcile(run: Run) {
  run.cases = [];
  for (const m of run.mappings)
    if (m.method === 'pending') {
      const source = run.sources.find((s) => s.id === m.sourceId)!;
      run.cases.push({
        id: `mapping:${m.id}`,
        kind: 'mapping',
        mappingId: m.id,
        sourceId: m.sourceId,
        title: `Where does “${m.column}” belong?`,
        reason: m.reason,
        value: m.column,
        options: m.candidates.slice(0, 3).map((c) => c.field),
        context: `${source.name} · samples: ${source.rows
          .slice(0, 3)
          .map((r) => r.values[m.column] || '(blank)')
          .join(' · ')}`,
      });
    }
  if (run.cases.length) {
    run.status = 'review';
    return;
  }
  const groups = new Map<
    string,
    { rows: RecordRow; issues: ReviewCase[]; values: Map<Field, Set<string>> }
  >();
  for (const source of run.sources)
    for (const raw of source.rows) {
      const sourceKey = rowKey(source.id, raw.line);
      const excluded = run.excludedSources.includes(sourceKey);
      const data: Employee = {};
      const issues: ReviewCase[] = [];
      for (const mapping of run.mappings.filter((m) => m.sourceId === source.id && m.target)) {
        const field = mapping.target!;
        const original = raw.values[mapping.column];
        const id = `cell:${sourceKey}:${field}`;
        const result = normalize(field, original);
        const value = decisionValue(run, id, result.value);
        if (value) data[field] = value;
        if (value !== original)
          audit(
            run,
            'Value normalized',
            `${source.name}, row ${raw.line} · ${field}. Safe normalization or reviewed correction applied.`,
            { id: `normalize:${run.id}:${id}:${value}`, before: original, after: value },
          );
        if (result.issue && !run.decisions[id] && !excluded)
          issues.push({
            id,
            kind: 'date',
            field,
            title: 'A date with two meanings',
            reason: result.issue,
            value: original,
            options: result.options || [],
            context: `${source.name} · row ${raw.line} · ${data.full_name || 'Employee'}`,
          });
      }
      const groupKey = excluded
        ? `excluded:${data.employee_id || sourceKey}`
        : data.employee_id
          ? `id:${data.employee_id}`
          : `row:${sourceKey}`;
      let group = groups.get(groupKey);
      if (!group) {
        group = {
          rows: {
            id: sourceKey,
            data: {},
            lineage: [],
            state: excluded ? 'excluded' : 'ready',
            attempts: 0,
          },
          issues: [],
          values: new Map(),
        };
        groups.set(groupKey, group);
      }
      group.rows.lineage.push({
        sourceId: source.id,
        source: source.name,
        line: raw.line,
        raw: raw.values,
      });
      for (const issue of issues) {
        issue.recordId = group.rows.id;
        group.issues.push(issue);
      }
      for (const field of fields)
        if (data[field]) {
          if (!group.values.has(field)) group.values.set(field, new Set());
          group.values.get(field)!.add(data[field]!);
        }
    }
  run.records = [];
  for (const { rows: row, issues, values } of groups.values()) {
    for (const field of fields) {
      const options = [...(values.get(field) || [])];
      const id = `conflict:${row.id}:${field}`;
      const value = decisionValue(run, id, options[0] || '');
      if (value) row.data[field] = value;
      if (options.length > 1 && !run.decisions[id] && row.state !== 'excluded')
        issues.push({
          id,
          kind: 'conflict',
          recordId: row.id,
          field,
          title: `Sources disagree on ${field.replace(/_/g, ' ')}`,
          reason:
            'The same employee appears in multiple exports with different values. No source has established precedence.',
          value: options.join(' ↔ '),
          options,
          context: `${row.data.full_name || row.data.employee_id} · ${row.lineage.map((l) => `${l.source}, row ${l.line}`).join(' / ')}`,
        });
      const validationId = `validation:${row.id}:${field}`;
      const corrected = decisionValue(run, validationId, row.data[field] || '');
      if (corrected) row.data[field] = corrected;
      else delete row.data[field];
      const identityId = `identity:${row.id}:${field}`;
      const identityCorrected = decisionValue(run, identityId, row.data[field] || '');
      if (identityCorrected) row.data[field] = identityCorrected;
    }
    if (row.state !== 'excluded') {
      for (const { field, error } of errors(row.data)) {
        if (issues.some((i) => i.field === field)) continue;
        const id = `validation:${row.id}:${field}`;
        // One bounded repair and a second validation. Never ask the model to
        // invent a required value or repeatedly retry an impossible repair.
        const repaired = normalize(field, row.data[field] || '');
        const secondError = fieldError(field, repaired.value);
        if (!secondError && !repaired.issue) {
          const before = row.data[field];
          if (repaired.value) row.data[field] = repaired.value;
          else delete row.data[field];
          audit(
            run,
            'Validation repair applied',
            `${field}: bounded normalization passed revalidation.`,
            { id: `repair:${run.id}:${id}`, recordId: row.id, before, after: repaired.value },
          );
          continue;
        }
        issues.push({
          id,
          kind: 'validation',
          recordId: row.id,
          field,
          title: row.data[field]
            ? `Check ${field.replace(/_/g, ' ')}`
            : `Missing ${field.replace(/_/g, ' ')}`,
          reason: `Validation before and after safe cleanup did not produce a valid value. ${secondError || error}. The agent will not invent personal data.`,
          value: row.data[field] || '',
          options: [],
          validationAttempts: 2,
          context: `${row.data.full_name || row.data.employee_id || 'Employee'} · ${row.lineage[0].source}, row ${row.lineage[0].line}`,
        });
      }
      run.cases.push(...issues);
    }
    if (row.lineage.length > 1)
      audit(
        run,
        'Employee records reconciled',
        `${row.data.full_name || row.data.employee_id}: ${row.lineage.length} source rows share an employee ID. All lineage retained; conflicting fields require review.`,
        {
          id: `merge:${run.id}:${row.id}`,
          recordId: row.id,
          after: row.lineage.map((l) => ({ source: l.source, line: l.line })),
        },
      );
    run.records.push(row);
  }
  // Check final edited identity keys as well as original reconciliation keys.
  for (const field of ['employee_id', 'email'] as Field[]) {
    const seen = new Map<string, RecordRow>();
    for (const row of run.records.filter((r) => r.state !== 'excluded')) {
      const value = row.data[field];
      if (!value) continue;
      const other = seen.get(value);
      if (!other) {
        seen.set(value, row);
        continue;
      }
      const id = `identity:${row.id}:${field}`;
      run.cases.push({
        id,
        kind: 'identity',
        recordId: row.id,
        field,
        title: `Two employees share ${field.replace(/_/g, ' ')}`,
        reason: `This value is also used by ${other.data.full_name || other.data.employee_id}. Correct the identity using client evidence or exclude this record. Names alone cannot prove identity.`,
        value,
        options: [],
        context: `${row.data.full_name || row.data.employee_id} · conflicting employee ${other.data.employee_id}`,
      });
    }
  }
  for (const row of run.records)
    if (row.state !== 'excluded')
      row.state = run.cases.some((c) => c.recordId === row.id) ? 'review' : 'ready';
  run.status = run.cases.length ? 'review' : 'processing';
}
export function resolveCase(run: Run, caseId: string, decision: Decision) {
  if (run.status !== 'review') throw new Error('This migration is not awaiting review.');
  const item = run.cases.find((c) => c.id === caseId);
  if (!item) throw new Error('This case is no longer pending. Refresh the review queue.');
  if (item.kind === 'mapping') {
    if (!['ignore', 'approve', 'correct'].includes(decision.action))
      throw new Error('Select a target field or ignore this column.');
    const m = run.mappings.find((m) => m.id === item.mappingId)!;
    if (decision.action === 'ignore') {
      m.method = 'ignored';
      m.target = null;
    } else {
      if (!fields.includes(decision.value as Field))
        throw new Error('Select a supported target field.');
      if (
        run.mappings.some(
          (other) =>
            other.id !== m.id && other.sourceId === m.sourceId && other.target === decision.value,
        )
      )
        throw new Error(
          'This target already has a source column. Ignore the competing column to avoid overwriting values.',
        );
      m.target = decision.value as Field;
      m.method = 'human';
    }
    m.reason = 'Explicit mapping decision by the consultant.';
  } else if (decision.action === 'exclude') {
    const row = run.records.find((r) => r.id === item.recordId)!;
    run.excludedSources.push(...row.lineage.map((l) => rowKey(l.sourceId, l.line)));
  } else {
    if (!['approve', 'correct'].includes(decision.action))
      throw new Error('Correct the value or exclude the record.');
    if (decision.value === undefined || !item.field)
      throw new Error('A corrected value is required.');
    if (decision.action === 'approve' && !item.options.includes(decision.value))
      throw new Error('Approve one of the proposed values or submit a correction.');
    const normalized = normalize(item.field, decision.value);
    if (normalized.issue) throw new Error('Choose an unambiguous value, such as YYYY-MM-DD.');
    const error = fieldError(item.field, normalized.value);
    if (error) throw new Error(error);
    if (
      ['email', 'employee_id'].includes(item.field) &&
      run.records.some(
        (r) =>
          r.id !== item.recordId &&
          r.state !== 'excluded' &&
          r.data[item.field!] === normalized.value,
      )
    )
      throw new Error(
        'Another employee already uses that identity value. Provide a unique value or exclude the record.',
      );
    decision.value = normalized.value;
  }
  run.decisions[caseId] = decision;
  audit(
    run,
    decision.action === 'exclude' ? 'Record excluded by consultant' : 'Review decision applied',
    `${item.title}. ${decision.action === 'exclude' ? 'All source rows for this employee were excluded.' : decision.action === 'ignore' ? 'Column explicitly ignored.' : `Consultant selected “${decision.value || '(omit optional value)'}”.`}`,
    {
      kind: 'human',
      recordId: item.recordId,
      before: item.value,
      after: decision,
      id: `decision:${run.id}:${caseId}:${randomUUID()}`,
    },
  );
  reconcile(run);
}
