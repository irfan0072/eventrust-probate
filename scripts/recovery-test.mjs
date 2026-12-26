/**
 * Emulator only. Proves two things on synthetic data:
 *  1. A browser cannot read or write the database or the files directly, signed in or not.
 *  2. A full copy of the records and files can be restored into an empty, disposable place and matches the original.
 * Start `npm run emulators` and run `npm run e2e:private` first, so that there is data to copy.
 * Production recovery uses managed Firestore exports and bucket versioning. See docs/upgrade/SETUP.md.
 */
import { createRequire } from 'node:module';
import { createHash, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const P = 'demo-evertrust', FS = '127.0.0.1:8085', ST = '127.0.0.1:9199', AU = '127.0.0.1:9099';
process.env.FIRESTORE_EMULATOR_HOST = FS; process.env.FIREBASE_STORAGE_EMULATOR_HOST = ST;
const req = createRequire(new URL('../functions/package.json', import.meta.url)), { initializeApp } = req('firebase-admin/app'), { getFirestore } = req('firebase-admin/firestore'), { getStorage } = req('firebase-admin/storage');
const app = initializeApp({ projectId: P }), live = getFirestore(app), spare = getFirestore(app, 'restore-test'), ok = (m) => console.log(`ok   ${m}`);
/** Same content gives the same text whatever the key order. An unexpected type stops the copy instead of losing data. */
const canon = (v, at = '') => { if (v === null || ['string', 'boolean'].includes(typeof v) || Number.isFinite(v)) return JSON.stringify(v); if (Array.isArray(v)) return `[${v.map((x, i) => canon(x, `${at}[${i}]`)).join()}]`; if (typeof v.toDate === 'function') return `T${v.toDate().toISOString()}`; if (Object.getPrototypeOf(v) === Object.prototype) return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k], `${at}.${k}`)}`).join()}}`; throw new Error(`Unsupported value at ${at}`); };
const sha = (x) => createHash('sha256').update(x).digest('hex');
const dump = async (db) => { const out = new Map(), walk = async (cols) => { for (const c of cols) await Promise.all((await c.listDocuments()).map(async (r) => { const d = await r.get(); if (d.exists) out.set(r.path, d.data()); await walk(await r.listCollections()); })); }; await walk(await db.listCollections()); return out; };
const digest = (m) => sha([...m].map(([p, d]) => `${p} ${canon(d, p)}`).sort().join('\n'));

// 1. Direct access
const pw = randomUUID(), { idToken } = await (await fetch(`http://${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: `direct.${pw.slice(0, 8)}@example.com`, password: pw, returnSecureToken: true }) })).json();
assert.ok(idToken); const src = await dump(live); assert.ok(src.size > 20, 'Run npm run e2e:private first, so that there is data.');
const doc = [...src.keys()].find((k) => /estates\/[^/]+$/.test(k)), base = `http://${FS}/v1/projects/${P}/databases/(default)/documents`, [files] = await getStorage(app).bucket(`${P}.appspot.com`).getFiles();
for (const [who, h] of [['signed-out visitor', {}], ['signed-in visitor', { authorization: `Bearer ${idToken}` }]]) {
  for (const [m, u, body] of [['GET', `${base}/${doc}`], ['PATCH', `${base}/${doc}`, '{"fields":{}}'], ['DELETE', `${base}/${doc}`], ['GET', `${base}/orgs`]]) assert.equal((await fetch(u, { method: m, headers: { 'content-type': 'application/json', ...h }, body })).status, 403, `${who} ${m} ${u}`);
  const o = `http://${ST}/v0/b/${P}.appspot.com/o`, fh = idToken && h.authorization ? { authorization: `Firebase ${idToken}` } : {};
  assert.equal((await fetch(`${o}/${encodeURIComponent(files[0]?.name ?? 'any/file')}?alt=media`, { headers: fh })).status, 403); assert.equal((await fetch(`${o}?name=${encodeURIComponent('orgs/x/new.txt')}`, { method: 'POST', headers: { 'content-type': 'text/plain', ...fh }, body: 'x' })).status, 403);
  ok(`A ${who} cannot read, change, delete or list records, or read or add files, without the API`);
}
// 2. Backup and restore
assert.equal((await dump(spare)).size, 0, 'The restore target must be empty.');
try {
  let w = spare.batch(), n = 0; for (const [p, d] of src) { w.create(spare.doc(p), d); if (++n % 400 === 0) { await w.commit(); w = spare.batch(); } } await w.commit();
  const copy = await dump(spare), a = digest(src), b = digest(copy); assert.equal(copy.size, src.size); assert.equal(b, a); ok(`${src.size} records restored into an empty database. SHA-256 matches (${a.slice(0, 12)})`);
  const est = [...copy].filter(([p]) => /\/estates\/[^/]+$/.test(p)); assert.ok(est.length); const last = [...copy.keys()].find((p) => p.includes('/audit/')) ?? [...copy.keys()][0];
  await spare.doc(last).delete(); assert.notEqual(digest(await dump(spare)), a); ok('The comparison notices one missing record');
  const bucket = getStorage(app).bucket(`${P}.appspot.com`), back = getStorage(app).bucket('restore-test'); let bytes = 0;
  for (const f of files) { const [buf] = await f.download(); await back.file(f.name).save(buf, { resumable: false }); const [again] = await back.file(f.name).download(); assert.equal(sha(again), sha(buf)); bytes += buf.length; } assert.ok(bucket);
  assert.ok(files.length, 'No file to restore.'); ok(`${files.length} files restored with matching SHA-256 (${bytes} bytes)`); await Promise.all(files.map((f) => back.file(f.name).delete()));
} finally { await fetch(`http://${FS}/emulator/v1/projects/${P}/databases/restore-test/documents`, { method: 'DELETE' }); assert.equal((await dump(spare)).size, 0); }
ok('The disposable copy was removed'); process.exit(0);
