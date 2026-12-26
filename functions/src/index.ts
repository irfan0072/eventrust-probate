import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { firestoreDb } from './db';
import { bucketFiles, emulatorScanner, firebaseIdentity, noScanner } from './firebase';
import { handle, type Req } from './http';
import type { Ports } from './ports';
import { dailyRun } from './service';

initializeApp();
/** Set only by the Firebase emulator suite. The deployed runtime never has it. */
const emulator = process.env.FUNCTIONS_EMULATOR === 'true';
/** The workspace stays off until the operator sets this in the function environment. */
const enabled = emulator || process.env.EVERTRUST_PRIVATE_ENABLED === 'true';
const ports: Ports = {
  db: firestoreDb(getFirestore()), identity: firebaseIdentity(getAuth()), files: bucketFiles(getStorage(), process.env.EVERTRUST_BUCKET), scanner: emulator ? emulatorScanner : noScanner,
  // No external model is connected to private records. See docs/upgrade/SETUP.md.
  model: null, now: () => new Date(), origins: (process.env.EVERTRUST_ORIGINS ?? '').split(',').map((x) => x.trim()).filter(Boolean), log: (e) => console.log(JSON.stringify(e)),
};
export const api = onRequest({ region: 'us-central1', memory: '512MiB', maxInstances: 10, timeoutSeconds: 60, cors: false }, async (q, r) => {
  if (!enabled) { r.status(503).set({ 'cache-control': 'no-store', 'content-type': 'application/json' }).send(JSON.stringify({ error: { code: 'disabled', message: 'The private workspace is not enabled on this deployment.' } })); return; }
  const req: Req = { method: q.method, path: q.path, query: Object.fromEntries(Object.entries(q.query).filter((x): x is [string, string] => typeof x[1] === 'string')), headers: Object.fromEntries(Object.entries(q.headers).map(([k, v]) => [k, Array.isArray(v) ? v.join('; ') : v])), body: q.rawBody ?? Buffer.alloc(0) };
  const res = await handle(ports, req); r.status(res.status).set(res.headers).send(res.body);
});
export const reminders = onSchedule({ schedule: 'every 1 hours', region: 'us-central1', retryCount: 3 }, async () => { if (enabled) await dailyRun(ports); });
