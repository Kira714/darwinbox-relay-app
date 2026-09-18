import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const baseURL = process.env.DEMO_URL || 'http://127.0.0.1:3001';
await mkdir('artifacts', { recursive: true });
const browser = await chromium.launch({ headless: true, slowMo: 180 });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  recordVideo: { dir: 'artifacts/raw-video', size: { width: 1440, height: 1000 } },
  reducedMotion: 'reduce',
});
const page = await context.newPage();
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const pauses = () => page.waitForTimeout(1600);
let demoId = '';
try {
  await page.goto(baseURL);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole('heading', { name: 'Good data. A smoother move.' })).toBeVisible();
  await page.screenshot({ path: 'artifacts/01-start.png', fullPage: true });
  await pauses();
  await page.getByRole('button', { name: 'Load sample migration' }).click();
  await page.getByRole('button', { name: 'Review decisions' }).waitFor();
  demoId = await page.evaluate(() => localStorage.getItem('relay-run') || '');
  await page.screenshot({ path: 'artifacts/02-overview.png', fullPage: true });
  await pauses();
  await page.getByRole('tab', { name: 'Field mappings' }).click();
  await expect(page.getByText('Source-to-target mappings')).toBeVisible();
  await pauses();
  await page.getByRole('tab', { name: 'Review queue' }).click();
  await expect(page.getByRole('heading', { name: 'A date with two meanings' })).toBeVisible();
  await page.locator('.review-form').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'artifacts/03-review.png', fullPage: true });
  await pauses();
  await page.getByRole('button', { name: /Apr 3, 2024/ }).click();
  await page.getByRole('button', { name: 'Confirm decision' }).click();
  await expect(page.getByRole('heading', { name: 'Sources disagree on department' })).toBeVisible();
  await pauses();
  await page.getByRole('button', { name: 'People People', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm decision' }).click();
  await expect(page.getByRole('heading', { name: 'Missing email' })).toBeVisible();
  await page.getByLabel('What should the target value be?').fill('aisha.khan@example.com');
  await pauses();
  await page.getByRole('button', { name: 'Confirm decision' }).click();
  await page.getByRole('button', { name: 'Retry failed records' }).waitFor();
  await page.getByRole('tab', { name: 'Records', exact: true }).click();
  await page.getByLabel('Filter record status').selectOption('failed');
  await expect(page.getByRole('button', { name: /Ethan Brown ethan.brown/ })).toBeVisible();
  await pauses();
  await page.getByRole('button', { name: 'Retry failed records' }).click();
  await expect(page.locator('.status-banner strong')).toHaveText('Migration complete', {
    timeout: 15000,
  });
  await page.getByLabel('Filter record status').selectOption('all');
  await page.screenshot({ path: 'artifacts/04-records.png', fullPage: true });
  await pauses();
  await page.getByRole('button', { name: 'View Maya Kapoor', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByText('people-export.csv · row 2', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Audit trail' }).click();
  await page.screenshot({ path: 'artifacts/05-audit.png', fullPage: false });
  await pauses();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Export audit' }).click(),
  ]);
  await download.saveAs('artifacts/demo-audit.json');
  await page.getByRole('tab', { name: 'Overview', exact: true }).click();
  await page.getByRole('button', { name: 'Roll back', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm rollback' }).click();
  await expect(page.locator('.status-banner strong')).toHaveText('Rolled back', { timeout: 15000 });
  await pauses();
  const target = await (await page.request.get(`${baseURL}/api/mock/employees`)).json();
  if (target.some((e: { owner: string }) => e.owner === demoId))
    throw new Error('Rollback left run-owned records behind');
  await page.screenshot({ path: 'artifacts/06-rollback.png', fullPage: true });
  if (errors.length) throw new Error(errors.join('\n'));
} finally {
  await context.close();
  const video = page.video();
  if (video) await video.saveAs('artifacts/demo.webm');
}
// Additional real-browser checks, kept outside the short walkthrough video.
const checks = await browser.newContext({
  viewport: { width: 390, height: 844 },
  reducedMotion: 'reduce',
});
const mobile = await checks.newPage();
mobile.on('pageerror', (e) => errors.push(e.message));
await mobile.goto(baseURL);
await mobile.evaluate(() => document.fonts.ready);
await mobile.screenshot({ path: 'artifacts/07-mobile.png', fullPage: true });
if (await mobile.evaluate(() => document.documentElement.scrollWidth > innerWidth))
  throw new Error('Mobile layout overflows viewport');
await mobile.getByRole('button', { name: 'Load sample migration' }).click();
await mobile.getByRole('button', { name: 'Review decisions' }).click();
await mobile.getByRole('button', { name: 'Confirm decision' }).click();
await expect(mobile.getByRole('heading', { name: 'Sources disagree on department' })).toBeVisible();
await mobile.screenshot({ path: 'artifacts/08-mobile-review.png', fullPage: true });
if (await mobile.evaluate(() => document.documentElement.scrollWidth > innerWidth))
  throw new Error('Mobile review overflows viewport');
await checks.close();
const aiContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const ai = await aiContext.newPage();
ai.on('pageerror', (e) => errors.push(e.message));
await ai.goto(baseURL);
await ai.getByLabel('Choose source files').setInputFiles(resolve('samples/semantic-headers.csv'));
await ai.getByRole('button', { name: 'Start migration', exact: true }).click();
await ai.getByRole('button', { name: 'Review decisions' }).click();
let aiRun = await (
  await ai.request.get(
    `${baseURL}/api/runs/${await ai.evaluate(() => localStorage.getItem('relay-run'))}`,
  )
).json();
if (!aiRun.mappings.some((m: { candidates: unknown[] }) => m.candidates.length))
  throw new Error('Expected actual local model inference; ensure model is ready');
while (aiRun.cases.length) {
  const item = aiRun.cases[0];
  const target =
    item.value === 'Organizational division'
      ? 'department'
      : item.value === 'Position held'
        ? 'job_title'
        : 'start_date';
  await ai.getByLabel('Choose the target field').selectOption(target);
  await ai.getByRole('button', { name: 'Apply mapping' }).click();
  aiRun = await (await ai.request.get(`${baseURL}/api/runs/${aiRun.id}`)).json();
}
await expect(ai.locator('.status-banner strong')).toHaveText('Migration complete', {
  timeout: 15000,
});
await ai.getByRole('tab', { name: 'Field mappings' }).click();
await ai.screenshot({ path: 'artifacts/09-model-mappings.png', fullPage: true });
await writeFile(
  'artifacts/model-migration.json',
  JSON.stringify(await (await ai.request.get(`${baseURL}/api/runs/${aiRun.id}`)).json(), null, 2),
);
await aiContext.close();
await browser.close();
if (errors.length) throw new Error(errors.join('\n'));
await writeFile(
  'artifacts/browser-verification.json',
  JSON.stringify(
    {
      passed: true,
      at: new Date().toISOString(),
      demoId,
      checks: [
        'desktop demo',
        'date resolution',
        'conflict resolution',
        'required-field correction',
        'automatic delivery',
        'retry',
        'lineage modal',
        'audit download',
        'rollback',
        '390px mobile upload and review',
        'no page errors',
        'real local model mapping and consultant resolution',
      ],
      pageErrors: errors,
    },
    null,
    2,
  ),
);
console.log('Browser workflow passed; recording: artifacts/demo.webm');
