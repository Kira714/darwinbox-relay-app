import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { randomUUID } from 'node:crypto';
import { parseFile } from '../server/ingest.js';
import { normalize, mapSources, reconcile, resolveCase } from '../server/engine.js';
import type { Run, Source } from '../server/types.js';
export function makeRun(sources: Source[]): Run {
  return {
    id: randomUUID(),
    name: 'Test',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: 'queued',
    sources,
    mappings: [],
    records: [],
    cases: [],
    decisions: {},
    excludedSources: [],
    events: [],
    modelMode: 'Test',
    demo: false,
  };
}
async function runCsv(csv: string) {
  const run = makeRun(await parseFile('test.csv', Buffer.from(csv)));
  await mapSources(run);
  reconcile(run);
  return run;
}
test('dates: only unique valid interpretations are normalized; invalid calendar values are rejected', () => {
  assert.equal(normalize('start_date', '18/06/2024').value, '2024-06-18');
  assert.equal(normalize('start_date', '06/18/2024').value, '2024-06-18');
  assert.equal(normalize('start_date', '02/02/2024').value, '2024-02-02');
  assert.deepEqual(normalize('start_date', '03/04/2024').options, ['2024-04-03', '2024-03-04']);
  assert.equal(normalize('start_date', '31/02/2024').value, '31/02/2024');
  assert.equal(normalize('start_date', '2024/02/29').value, '2024-02-29');
});
test('sample exports reconcile safely with exactly three contextual data reviews', async () => {
  const sources = (
    await Promise.all(
      ['people-export.csv', 'directory-export.csv'].map(async (f) =>
        parseFile(f, await readFile(`samples/${f}`)),
      ),
    )
  ).flat();
  const run = makeRun(sources);
  await mapSources(run);
  reconcile(run);
  assert.equal(run.records.length, 12);
  assert.equal(run.cases.length, 3);
  assert.deepEqual(run.cases.map((c) => c.kind).sort(), ['conflict', 'date', 'validation']);
  assert.equal(run.records[0].data.full_name, 'Maya Kapoor');
  assert.equal(run.records[0].data.email, 'maya.kapoor@example.com');
  assert.equal(run.records[0].lineage.length, 2);
  assert.equal(run.records[0].lineage[0].raw['Full Name'], '  Maya   Kapoor  ');
  const date = run.cases.find((c) => c.kind === 'date')!;
  assert.throws(
    () => resolveCase(run, date.id, { action: 'correct', value: '2024-02-31', at: '' }),
    /real date/,
  );
  resolveCase(run, date.id, { action: 'approve', value: '2024-04-03', at: '' });
  assert.equal(run.cases.length, 2);
  const conflict = run.cases.find((c) => c.kind === 'conflict')!;
  resolveCase(run, conflict.id, { action: 'approve', value: 'People', at: '' });
  assert.equal(run.cases.length, 1);
  resolveCase(run, run.cases[0].id, { action: 'correct', value: 'aisha.khan@example.com', at: '' });
  assert.equal(run.cases.length, 0);
  assert.ok(run.records.every((r) => r.state === 'ready'));
  assert.equal(run.events.filter((e) => e.kind === 'human').length, 3);
  const count = run.events.length;
  reconcile(run);
  assert.equal(run.events.length, count, 'Reprocessing must not duplicate automatic audit events');
});
test('unknown mappings are reviewed before interpreting records; competing columns cannot overwrite a target', async () => {
  const run = await runCsv(
    'Staff ID,Employee Name,Work Email,Email,Mystery\nEMP-1,Ada Lovelace,ada@example.com,other@example.com,value',
  );
  assert.equal(run.cases.length, 2);
  assert.equal(run.records.length, 0);
  const competing = run.cases.find((c) => c.value === 'Email')!;
  assert.throws(
    () => resolveCase(run, competing.id, { action: 'correct', value: 'email', at: '' }),
    /already has/,
  );
  resolveCase(run, competing.id, { action: 'ignore', at: '' });
  resolveCase(run, run.cases[0].id, { action: 'ignore', at: '' });
  assert.equal(run.records[0].data.email, 'ada@example.com');
  assert.equal(run.cases.length, 0);
});
test('identity collisions never silently merge different IDs or same names', async () => {
  const run = await runCsv(
    'Staff ID,Full Name,Email\nEMP-1,Same Name,shared@example.com\nEMP-2,Same Name,shared@example.com',
  );
  assert.equal(run.records.length, 2);
  assert.equal(run.cases[0].kind, 'identity');
  assert.throws(
    () =>
      resolveCase(run, run.cases[0].id, { action: 'correct', value: 'shared@example.com', at: '' }),
    /already uses/,
  );
  resolveCase(run, run.cases[0].id, { action: 'correct', value: 'unique@example.com', at: '' });
  assert.equal(run.cases.length, 0);
  assert.equal(run.records[1].data.email, 'unique@example.com');
});
test('missing IDs stay separate; corrected IDs are checked for collision', async () => {
  const run = await runCsv(
    'Staff ID,Full Name,Email\nEMP-1,Ada One,ada@example.com\n,Ada Two,ada2@example.com',
  );
  assert.equal(run.records.length, 2);
  assert.throws(
    () => resolveCase(run, run.cases[0].id, { action: 'correct', value: 'EMP-1', at: '' }),
    /already uses/,
  );
  resolveCase(run, run.cases[0].id, { action: 'correct', value: 'EMP-2', at: '' });
  assert.equal(run.cases.length, 0);
  assert.equal(run.records[1].data.employee_id, 'EMP-2');
});
test('excluding a record clears all its issues while other employees remain blocked', async () => {
  const run = await runCsv(
    'Staff ID,Full Name,Email,Start Date\nEMP-1,Ada One,,03/04/2024\nEMP-2,Ada Two,,2024-01-01',
  );
  assert.equal(run.cases.length, 3);
  resolveCase(run, run.cases[0].id, { action: 'exclude', at: '' });
  assert.equal(run.cases.length, 1);
  assert.equal(run.records[0].state, 'excluded');
  assert.equal(run.cases[0].recordId, run.records[1].id);
});
test('CSV parsing handles quoting, BOM and rejects repeated/blank headers and uneven records', async () => {
  const [source] = await parseFile(
    'data.csv',
    Buffer.from('\ufeffStaff ID,Full Name,Email\r\nEMP-1,"Doe, Jane",jane@example.com'),
  );
  assert.equal(source.rows[0].values['Full Name'], 'Doe, Jane');
  await assert.rejects(parseFile('bad.csv', Buffer.from('Email,email\na,b')), /unique/);
  await assert.rejects(parseFile('bad.csv', Buffer.from('Email,\na,b')), /nonempty/);
  await assert.rejects(
    parseFile('bad.csv', Buffer.from('Email,Name\na,b,c')),
    /Invalid Record Length/,
  );
  await assert.rejects(parseFile('bad.xls', Buffer.from('bad')), /only UTF-8 CSV/);
});
test('XLSX sheets retain numeric IDs, true dates and Unicode; formulas are refused', async () => {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('People');
  sheet.addRow(['Staff ID', 'Full Name', 'Work Email', 'Start Date']);
  sheet.addRow([101, 'Zoë Nguyễn', 'zoe@example.com', new Date('2024-04-18T00:00:00Z')]);
  const parsed = await parseFile('workbook.xlsx', Buffer.from(await book.xlsx.writeBuffer()));
  assert.equal(parsed[0].rows[0].values['Staff ID'], '101');
  assert.equal(parsed[0].rows[0].values['Start Date'], '2024-04-18');
  assert.equal(parsed[0].rows[0].values['Full Name'], 'Zoë Nguyễn');
  sheet.getCell('D2').value = { formula: 'TODAY()', result: 45500 };
  await assert.rejects(
    parseFile('formula.xlsx', Buffer.from(await book.xlsx.writeBuffer())),
    /formula or error/,
  );
});
test('CSV provenance retains physical start lines across blanks and multiline quoted cells', async () => {
  const [source] = await parseFile('multiline.csv', Buffer.from('ID,Name\n\n1,"A\nB"\n\n2,C\n'));
  assert.deepEqual(
    source.rows.map((r) => r.line),
    [3, 6],
  );
});
test('excluding a conflicted duplicate keeps its lineage consolidated', async () => {
  const run = await runCsv(
    'Staff ID,Full Name,Email,Department\nEMP-1,Ada One,ada@example.com,Sales\nEMP-1,Ada One,ada@example.com,People',
  );
  resolveCase(run, run.cases[0].id, { action: 'exclude', at: '' });
  assert.equal(run.records.length, 1);
  assert.equal(run.records[0].state, 'excluded');
  assert.equal(run.records[0].lineage.length, 2);
  assert.equal(run.cases.length, 0);
});
