/**
 * Browser verification of the twelve claims, all mandatory routes and key safeguards.
 * Usage: node e2e/verify.mjs [baseUrl] [--write]   (--write records results for /project)
 * Needs Google Chrome. Each check runs in its own fresh browser context, so results do not depend on order.
 */
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const base = (process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://localhost:4173').replace(/\/$/, ''), write = process.argv.includes('--write');
const remote = !base.includes('localhost');
const E = 'eleanor-whitmore', shots = 'e2e/shots'; mkdirSync(shots, { recursive: true });
// HTTP/2 only: some networks slow HTTP/3 so much that downloads stall.
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-quic'] });
const ROUTES = ['/', '/app', '/demo-user', '/demo-admin', '/cases', `/cases/${E}`, '/assets', '/beneficiaries', '/distributions', '/documents', '/timeline', '/communications', '/assistant', '/admin', '/features', '/prompt', '/docs', '/documentation', '/presentation', '/pitchdeck', '/architecture', '/data', '/security', '/audit', '/judges', '/project'];

async function session(fn, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true, ...opts }), page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(remote ? 30000 : 9000); // a remote site needs time to download on a slow connection
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const go = async (p) => { const r = await page.goto(base + p, { waitUntil: 'load' }); await page.locator('h1').first().waitFor(); return r; };
  try { return await fn({ page, go, errors }); } finally { await ctx.close(); }
}
const results = { claims: [], routes: [], checks: [] };
const claimSteps = {}; // the same steps, reused for runs that share one browser session
const run = (group, id, name, fn, opts) => { if (group === 'claims') claimSteps[id] = fn; return async () => { try { const detail = await session(fn, opts); results[group].push({ id, name, pass: true, detail: detail ?? 'As expected' }); } catch (e) { results[group].push({ id, name, pass: false, detail: String(e.message).split('\n')[0].slice(0, 220) }); } }; };
const totals = (page) => page.getByTestId('totals').innerText(), btn = (page, name) => page.getByRole('button', { name, exact: true }).first();
const text = async (loc) => (await loc.innerText()).replace(/\s+/g, ' ');
const dl = async (page, click) => { const [d] = await Promise.all([page.waitForEvent('download'), click()]); return { name: d.suggestedFilename(), body: readFileSync(await d.path(), 'utf8') }; };

const jobs = [
  run('claims', '01', 'Estates', async ({ page, go }) => {
    await go('/cases?as=executor'); await btn(page, 'New estate').click(); const d = page.getByRole('dialog');
    await d.getByLabel("Decedent's full name").fill('Testa Fictional'); await d.getByLabel('Jurisdiction').fill('Oregon, United States'); await d.getByLabel('Executor').fill('Ira Fictional'); await d.getByRole('button', { name: 'Save estate' }).click();
    await page.getByRole('heading', { name: 'Estate of Testa Fictional' }).waitFor(); await go('/cases'); await page.getByLabel('Search estates').fill('Testa'); assert.equal(await page.locator('tbody tr').count(), 1);
    await page.getByRole('button', { name: 'Edit Estate of Testa Fictional' }).click(); await page.getByRole('dialog').getByLabel('Notes').fill('Edited note 77'); await page.getByRole('dialog').getByRole('button', { name: 'Save estate' }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' }); await page.reload(); await page.getByLabel('Search estates').fill('note 77'); assert.equal(await page.locator('tbody tr').count(), 1); await page.getByLabel('Search estates').fill(''); await page.getByLabel('Stage').selectOption('Completed'); assert.equal(await page.locator('tbody tr').count(), 1);
    return 'Created, edited, searched and filtered an estate; it remained after reload';
  }),
  run('claims', '02', 'Recalculation', async ({ page, go }) => {
    await go(`/assets?as=executor&estate=${E}&record=ew-vehicle`); assert.match(await totals(page), /\$1,100,000/); await page.getByRole('dialog').getByLabel('Value (USD)').fill('45000'); await btn(page, 'Save record').click(); await page.getByRole('dialog').waitFor({ state: 'hidden' }); assert.match(await totals(page), /\$1,110,000/);
    await go('/distributions'); const t = await text(page.locator('main')); for (const x of ['$444,000', '$388,500', '$277,500']) assert.ok(t.includes(x), x); await go(`/assets?estate=${E}&record=ew-vehicle`); await page.getByRole('dialog').getByLabel('Value (USD)').fill('35000'); await btn(page, 'Save record').click(); await page.getByRole('dialog').waitFor({ state: 'hidden' }); assert.match(await totals(page), /\$1,100,000/); return 'Distributable moved from $1,100,000 to $1,110,000; allocations became $444,000, $388,500 and $277,500; restoring the value restored $1,100,000';
  }),
  run('claims', '03', 'Invalid shares', async ({ page, go }) => {
    const share = async (v) => { await go('/beneficiaries?as=executor&estate=robert-alvarez&record=ra-tomas'); await page.getByLabel('Share (%)').fill(v); await btn(page, 'Save beneficiary').click(); await page.getByRole('dialog').waitFor({ state: 'hidden' }); await go('/distributions?estate=robert-alvarez'); };
    await share('30'); assert.match(await text(page.locator('main')), /total 90\.00%/); assert.ok(await btn(page, 'Request review').isDisabled()); await share('40'); await page.getByText('All approval checks pass.').waitFor(); assert.ok(await btn(page, 'Request review').isEnabled()); return 'Request review was disabled at 90% and enabled at 100%';
  }),
  run('claims', '04', 'Property simulation', async ({ page, go }) => {
    await go(`/distributions?as=executor&estate=${E}&tab=simulator&preset=property&amount=7500000`); const t = await text(page.getByTestId('comparison')); for (const x of ['$1,025,000', '$410,000', '$358,750', '$256,250']) assert.ok(t.includes(x), x); await go('/assets'); assert.match(await text(page.locator('tbody').first()), /\$850,000/); assert.match(await totals(page), /\$1,100,000/); return 'Simulated $1,025,000 with $410,000, $358,750 and $256,250; the record stayed at $850,000';
  }),
  run('claims', '05', 'Extraction', async ({ page, go }) => {
    await go(`/documents?as=executor&estate=${E}&add=1`); await btn(page, 'Sample will').click(); await btn(page, 'Extract and add').click(); const t = await text(page.getByTestId('fields')); for (const x of ['Harriet Cole', '$5,000', 'June 2, 2021', 'Daniel Whitmore']) assert.ok(t.includes(x), x); return 'Found names, $5,000 and June 2, 2021 with source sentences';
  }),
  run('claims', '06', 'Estate review', async ({ page, go }) => {
    await go(`/assistant?as=executor&estate=${E}&tab=review`); await btn(page, 'Run estate review').click(); const f = page.getByTestId('findings'); await f.getByText('Missing evidence for Northfield').waitFor(); const t = await text(f); for (const x of ['Conflicting valuations', '$815,000', 'Outstanding obligation not verified']) assert.ok(t.includes(x), x); await page.getByText('Execution trace').waitFor(); await f.getByRole('button', { name: /Property appraisal/ }).first().click(); await page.getByRole('heading', { name: 'Property appraisal: 18 Alder Lane' }).waitFor(); return 'All three finding types appeared, and a citation opened its document';
  }),
  run('claims', '07', 'Tasks', async ({ page, go }) => {
    const up = async () => { await go('/app'); return Number((await page.getByTestId('stat-upcoming').locator('span').nth(1).innerText()).trim()); };
    await go('/demo-user'); const a = await up(); await go(`/timeline?estate=${E}&add=1`); await page.getByLabel('Task', { exact: true }).fill('Call the insurer'); await btn(page, 'Save task').click(); await page.getByRole('dialog').waitFor({ state: 'hidden' }); const b = await up(); await page.getByTestId('deadlines').getByText('Call the insurer').waitFor(); await btn(page, 'Complete Call the insurer').click(); const c = await up(); await go('/timeline'); await btn(page, 'Reopen Call the insurer').click(); const d = await up(); assert.deepEqual([b, c, d], [a + 1, a, a + 1]); return `Dashboard count went ${a}, ${b}, ${c}, ${d}`;
  }),
  run('claims', '08', 'Communications', async ({ page, go }) => {
    await go(`/communications?as=executor&estate=${E}&compose=ew-olivia`); await btn(page, 'Generate draft').click(); const m = page.getByLabel('Message', { exact: true }), v = await m.inputValue(); assert.ok(v.includes('$385,000') && !v.includes('$440,000')); await m.fill(`${v}\n\nEdited line 42.`); const f = await dl(page, () => btn(page, 'Download').click()); assert.ok(f.body.includes('Edited line 42.') && f.body.includes('Olivia')); return `Downloaded ${f.name} with the edit and only Olivia's allocation`;
  }),
  run('claims', '09', 'Scenarios', async ({ page, go }) => {
    await go(`/distributions?as=executor&estate=${E}&tab=simulator&preset=claim&amount=4000000`); await page.getByLabel('Scenario name').fill('Judge claim test'); await btn(page, 'Save scenario').click(); await btn(page, 'Reset').click(); assert.ok(!(await text(page.getByTestId('comparison'))).includes('$1,060,000')); await btn(page, 'Reopen').click(); assert.ok((await text(page.getByTestId('comparison'))).includes('$1,060,000')); const f = await dl(page, () => btn(page, 'Export comparison').click()); assert.ok(f.body.includes('Judge claim test') && f.body.includes('1060000.00')); return `Saved, reopened and exported ${f.name}`;
  }),
  run('claims', '10', 'Reminder threshold', async ({ page, go }) => {
    await go('/admin?as=admin&tab=automation'); const n = async () => parseInt(await page.getByTestId('alert-count').innerText(), 10), a = await n(); await btn(page, '30 days').click(); const b = await n(); await btn(page, '1 day').click(); const c = await n(); assert.ok(b > a && c < a); return `Deadline alerts: ${a} at 7 days, ${b} at 30 days, ${c} at 1 day`;
  }),
  run('claims', '11', 'Audit', async ({ page, go }) => {
    await go('/audit?as=executor'); const li = page.getByTestId('events').locator('> li'), a = await li.count(); await page.getByLabel('Search events').fill('appraisal'); const b = await li.count(); assert.ok(b > 0 && b < a); await page.getByLabel('Record type').selectOption('document'); const f = await dl(page, () => btn(page, 'Export CSV').click()), g = await dl(page, () => btn(page, 'Export JSON').click()); assert.ok(f.body.includes('Document reviewed')); assert.ok(JSON.parse(g.body).every((e) => e.recordType === 'document')); return `Search narrowed ${a} events to ${b}; CSV and JSON downloaded`;
  }),
  run('claims', '12', 'Role switching', async ({ page, go }) => {
    await go('/demo-admin'); assert.ok(page.url().endsWith('/admin')); await page.getByRole('heading', { name: 'Administration', exact: true }).waitFor(); await page.getByLabel('Demo role').selectOption('executor'); await page.getByText('Not available to the Executor role').waitFor(); await go('/demo-user'); await page.getByRole('heading', { name: 'Estate of Eleanor Whitmore' }).waitFor(); await page.reload(); assert.equal(await page.getByLabel('Demo role').inputValue(), 'executor'); return 'Both workspaces opened without sign-in, and the executor was kept out of administration';
  }),

  run('checks', 'walk', 'Guided walkthrough', async ({ page, go, errors }) => {
    await go('/judges'); await btn(page, 'Start walkthrough').click(); const w = page.getByRole('region', { name: 'Guided walkthrough' }); for (let i = 1; i <= 7; i++) { await w.getByText(`Step ${i} of 7`).waitFor(); await page.waitForTimeout(150); await w.getByRole('button', { name: i === 7 ? 'Finish' : 'Next' }).click(); } await w.waitFor({ state: 'hidden' }); assert.deepEqual(errors, []); return 'All seven steps opened and finished at the Judge Hub';
  }),
  run('checks', 'approve', 'Approval workflow and invalidation', async ({ page, go }) => {
    await go('/distributions?as=executor&estate=robert-alvarez'); await btn(page, 'Request review').click(); await page.getByText('Only the Attorney role can approve').waitFor(); assert.ok(await btn(page, 'Approve simulation').isDisabled()); await page.getByLabel('Demo role').selectOption('attorney'); await btn(page, 'Approve simulation').click(); await page.getByRole('dialog').getByRole('button', { name: 'Approve simulation' }).click(); await page.getByText(/^Approved simulation: /).waitFor(); await go('/assets?record=ra-money'); await page.getByLabel('Value (USD)').fill('80000'); await btn(page, 'Save record').click(); await page.getByRole('dialog').waitFor({ state: 'hidden' }); await go('/distributions'); await page.getByText('Earlier approval no longer applies').waitFor(); return 'The executor could not approve, the attorney could, and a later edit invalidated the approval';
  }),
  run('checks', 'pdf', 'PDF text extraction', async ({ page, go }) => {
    const line = 'BT /F1 12 Tf 72 720 Td (Creditor notice. Helena Marsh claims $7,250 for work on April 9, 2026.) Tj ET', objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${line.length}>>\nstream\n${line}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']; let pdf = '%PDF-1.4\n'; const off = objs.map((o, i) => { const at = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; }), x = pdf.length; pdf += `xref\n0 6\n0000000000 65535 f \n${off.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
    await go(`/documents?as=executor&estate=${E}&add=1`); await page.getByLabel('Choose a file').setInputFiles({ name: 'notice.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf) }); await page.waitForFunction(() => document.querySelector('dialog[open] textarea')?.value.includes('Helena')); await btn(page, 'Extract and add').click(); const t = await text(page.getByTestId('fields')); for (const v of ['Helena Marsh', '$7,250', 'April 9, 2026']) assert.ok(t.includes(v), v); return 'A generated text PDF was read in the browser, and its fields were extracted';
  }),
  run('checks', 'avery', 'Avery answers with citations and context', async ({ page, go }) => {
    await go(`/assistant?as=executor&estate=${E}`); const ask = async (q) => { await page.getByLabel('Ask Avery').fill(q); await btn(page, 'Ask').click(); }; await ask("Explain Olivia's distribution."); await page.getByText(/projected distribution is \$385,000/).waitFor(); await ask('What about Noah?'); await page.getByText(/projected distribution is \$275,000/).waitFor(); await ask('What if property value falls by $75,000?'); await page.getByText(/to \$1,025,000/).first().waitFor(); await ask('How much does Margaret Chen owe?'); await page.getByText(/limited to the Estate of Eleanor/).waitFor(); return 'Answers matched the records, a follow-up used context, and a cross-estate question was refused';
  }),
  run('checks', 'private', 'Beneficiary restriction', async ({ page, go }) => {
    await go('/app?as=beneficiary'); const t = await text(page.locator('main')); assert.ok(t.includes('$385,000') && !/Noah|\$440,000|\$275,000/.test(t)); for (const p of ['/assets', '/cases', '/distributions', '/audit', '/documents', '/communications', '/assistant', '/admin', `/cases/${E}`]) { await page.goto(base + p); await page.getByText('Not available to the Beneficiary role').first().waitFor(); } return 'Olivia saw only her own share, and nine work areas were closed';
  }),
  run('checks', 'data', 'Data export and confirmed reset', async ({ page, go }) => {
    await go('/admin?as=admin&tab=privacy'); const f = await dl(page, () => btn(page, 'Export all data').click()); assert.equal(JSON.parse(f.body).estates.length, 5); await btn(page, 'Reset sample data').click(); await page.getByRole('dialog').getByRole('button', { name: 'Delete and reset' }).click(); await page.getByText('Demo data reset').first().waitFor(); return 'JSON export contained five estates, and reset asked for confirmation';
  }),
  run('checks', 'keys', 'Search shortcut and slide keys', async ({ page, go }) => {
    await go('/app?as=executor'); await page.keyboard.press('Control+k'); await page.getByLabel('Search estates, records and pages').fill('Lakeside'); await page.keyboard.press('Enter'); await page.waitForURL(/documents|timeline|assets/); await go('/pitchdeck'); const a = await text(page.locator('main')); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300); assert.notEqual(await text(page.locator('main')), a); return 'Ctrl+K opened search, Enter opened a record, and arrow keys changed slides';
  }),
  run('checks', 'admin', 'Direct visit to /admin', async ({ page, go }) => {
    await go('/admin'); await page.getByText('Not available to the Executor role').waitFor(); await page.getByText('Sample data only. No sign-in is needed.').waitFor(); assert.equal(await page.getByRole('tab').count(), 0); await btn(page, 'Open sample administrator view').click(); await page.getByRole('heading', { name: 'Administration', exact: true }).waitFor(); assert.equal(await page.getByLabel('Demo role').inputValue(), 'admin'); return 'A first visit kept the executor out and opened the sample administrator view with one deliberate click';
  }),
  run('checks', 'nav', 'Navigation follows the role', async ({ page, go }) => {
    const items = async () => (await page.getByRole('navigation', { name: 'Main' }).getByRole('link').allInnerTexts()).map((x) => x.trim()), main = ['Overview', 'Estates', 'Finances', 'Documents', 'Tasks', 'Messages'];
    await go('/app?as=executor'); assert.deepEqual(await items(), [...main, 'Avery', 'Audit history']); await go('/app?as=admin'); assert.deepEqual(await items(), [...main, 'Avery', 'Audit history', 'Administration']); await go('/app?as=beneficiary'); assert.deepEqual(await items(), ['Overview']);
    for (const p of ['/assets', '/beneficiaries', '/distributions']) { await go(`${p}?as=executor`); assert.equal(await page.getByRole('navigation', { name: 'Finances' }).locator('[aria-current=page]').count(), 1); assert.equal(await page.getByRole('navigation', { name: 'Main' }).locator('[aria-current=page]').innerText(), 'Finances'); } return 'Six main destinations, role-specific extras, and Finances stays selected on its three pages';
  }),
  run('checks', 'isolated', 'Private workspace is closed on this site', async ({ page, errors }) => {
    for (const p of ['/workspace', '/login', '/register', '/workspace/any/estates/x']) { await page.goto(base + p); await page.getByRole('heading', { name: 'Private workspace is not available here' }).waitFor(); assert.ok(!/Whitmore|Password/.test(await page.locator('body').innerText())); } assert.deepEqual(errors, []); return 'Private addresses show one closed message, no form and no sample records';
  }),
  run('checks', 'three', 'Three random claims in one session, no reset', async (s) => {
    const n = Object.keys(claimSteps).sort(() => Math.random() - 0.5).slice(0, 3), t = Date.now(); for (const x of n) try { await claimSteps[x](s); } catch (e) { throw new Error(`Claim ${x} after ${n.join(', ')}: ${e.message}`); } assert.deepEqual(s.errors, []); return `Claims ${n.join(', ')} passed in this order in one session (${((Date.now() - t) / 1000).toFixed(1)} s)`;
  }),
  run('checks', 'twelve', 'All twelve claims in one session, shuffled, no reset', async (s) => {
    const n = Object.keys(claimSteps).sort(() => Math.random() - 0.5); for (const x of n) try { await claimSteps[x](s); } catch (e) { throw new Error(`Claim ${x} in order ${n.join(' ')}: ${e.message}`); } assert.deepEqual(s.errors, []); return `Order: ${n.join(', ')}`;
  }),
  run('checks', 'timed', 'Seven-step walkthrough under two minutes', async ({ page, go, errors }) => {
    // Machine time plus a reading allowance: 200 words a minute for every instruction, and 4 seconds to find each control. No person was timed.
    const t = Date.now(); let words = 0, clicks = 1; await go('/judges'); await btn(page, 'Start walkthrough').click(); const w = page.getByRole('region', { name: 'Guided walkthrough' });
    const act = { 2: async () => { await btn(page, 'Run estate review').click(); await page.getByTestId('findings').getByText('Conflicting valuations').first().waitFor(); }, 3: async () => { await btn(page, 'Compare').click(); const d = page.getByRole('dialog'); await d.getByText('Property appraisal: 18 Alder Lane').first().waitFor(); await d.getByText('Inventory draft').first().waitFor(); await d.getByRole('button', { name: 'Close' }).click(); await d.waitFor({ state: 'hidden' }); }, 5: async () => { await page.getByTestId('comparison').getByText('$358,750').waitFor(); }, 6: async () => { await btn(page, 'Generate draft').click(); await btn(page, 'Submit for review').click(); }, 7: async () => { await page.getByTestId('events').getByText('Message submitted for review').first().waitFor(); } };
    for (let i = 1; i <= 7; i++) { await w.getByText(`Step ${i} of 7`).waitFor(); words += (await w.innerText()).split(/\s+/).length; if (act[i]) { await act[i](); clicks += i === 6 ? 2 : i === 3 ? 2 : i === 2 ? 1 : 0; } await w.getByRole('button', { name: i === 7 ? 'Finish' : 'Next' }).click(); clicks++; }
    const machine = (Date.now() - t) / 1000, total = machine + words / 200 * 60 + clicks * 4; assert.deepEqual(errors, []); assert.ok(total < 120, `Estimate is ${total.toFixed(0)} s`); return `Estimate ${total.toFixed(0)} s: ${machine.toFixed(1)} s machine time, ${words} words at 200 a minute, ${clicks} actions at 4 s. No person was timed`;
  }),
  run('checks', 'draw', 'Random claim draw', async ({ page, go }) => { await go('/features'); await btn(page, 'Draw Three Random Claims').click(); const n = await page.getByTestId('drawn').locator('> li .serif').allInnerTexts(); assert.equal(new Set(n).size, 3); return `Drew three distinct claims: ${n.join(', ')}`; }),
  run('checks', 'prompt', 'Master Prompt published verbatim', async ({ page, go }) => { await go('/prompt'); const f = await dl(page, () => btn(page, 'Download').click()); assert.equal(f.body, readFileSync('MASTER_PROMPT.md', 'utf8')); return `Download is identical to MASTER_PROMPT.md (${f.body.length} characters)`; }),
  run('checks', 'links', 'Internal links', async ({ page, go }) => { const seen = new Set(); for (const p of ['/', '/app', '/judges', '/features', '/docs', '/security', '/data', '/project', '/architecture', `/cases/${E}`]) { await go(p); await page.waitForTimeout(150); for (const h of await page.locator('a[href^="/"]').evaluateAll((a) => a.map((x) => x.getAttribute('href')))) seen.add(h.split(/[?#]/)[0]); } for (const h of seen) { await go(h); assert.ok(!(await page.getByText('Page not found').count()), h); } return `${seen.size} distinct internal paths opened`; }),
  ...ROUTES.map((r, i) => run('routes', r, r, async ({ page, go, errors }) => {
    const res = await go(r); assert.equal(res.status(), 200); await page.waitForTimeout(350); assert.equal(await page.getByText(/Page not found|could not be shown/).count(), 0); assert.deepEqual(errors, []); await page.screenshot({ path: `${shots}/${String(i).padStart(2, '0')}.png` }); const h = await page.locator('h1').first().innerText();
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200); const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); await page.screenshot({ path: `${shots}/${String(i).padStart(2, '0')}m.png` }); assert.ok(over <= 1, `Page overflows by ${over}px at 390px`); return `Status 200, heading "${h.slice(0, 60)}", no console errors, no overflow at 390px`;
  })),
];
const queue = [...jobs]; await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await queue.shift()(); })); await browser.close();
results.claims.sort((a, b) => a.id.localeCompare(b.id)); results.routes.sort((a, b) => ROUTES.indexOf(a.id) - ROUTES.indexOf(b.id));
for (const [g, xs] of Object.entries(results)) { console.log(`${g}: ${xs.filter((x) => x.pass).length}/${xs.length}`); xs.filter((x) => !x.pass).forEach((x) => console.log(`  FAIL ${x.id}: ${x.detail}`)); }
if (write) { let unit = null; try { const u = JSON.parse(readFileSync('e2e/shots/unit.json', 'utf8')); unit = { passed: u.numPassedTests, failed: u.numFailedTests }; } catch { /* unit results are optional */ } writeFileSync('src/config/verification.json', JSON.stringify({ ranAt: new Date().toISOString(), target: base, unit, ...results }, null, 2)); }
process.exit(Object.values(results).flat().some((x) => !x.pass) ? 1 : 0);
