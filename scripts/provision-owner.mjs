/**
 * Creates one organization with its first administrator. A trusted operator runs this once per organization.
 * The person registers and verifies their email first. This script never creates an account or a password.
 *   node scripts/provision-owner.mjs --project <id> --email <address> --org <short-id> --name "<Organization>" --zone America/Chicago [--confirm]
 */
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const a = Object.fromEntries(process.argv.slice(2).join('\0').split(/(?:^|\0)--/).filter(Boolean).map((x) => { const [k, ...v] = x.split('\0'); return [k, v.join(' ') || true]; }));
for (const k of ['project', 'email', 'org', 'name', 'zone']) if (typeof a[k] !== 'string') { console.error(`Missing --${k}`); process.exit(1); }
if (!/^[a-z0-9-]{3,40}$/.test(a.org)) { console.error('--org must be 3 to 40 lowercase letters, digits or hyphens.'); process.exit(1); }
new Intl.DateTimeFormat('en-US', { timeZone: a.zone });
const root = new URL('..', import.meta.url), req = createRequire(new URL('functions/package.json', root));
const { initializeApp } = req('firebase-admin/app'), { getAuth } = req('firebase-admin/auth'), { getFirestore } = req('firebase-admin/firestore');
initializeApp({ projectId: a.project });
const u = await getAuth().getUserByEmail(a.email).catch(() => null);
if (!u) { console.error('No account uses this address. Ask the person to register first.'); process.exit(1); }
if (!u.emailVerified) { console.error('This address is not verified yet.'); process.exit(1); }
console.log(`Project ${a.project}: create "${a.name}" (${a.org}) with ${a.email} as administrator.`);
if (!a.confirm) { console.log('Nothing was changed. Add --confirm to continue.'); process.exit(0); }
const out = `${mkdtempSync(new URL('functions/lib-', root).pathname.replaceAll('%20', ' '))}/service.mjs`;
const { fileURLToPath } = await import('node:url'), here = fileURLToPath(root);
await build({ stdin: { contents: "export { provisionOwner } from './functions/src/service';export { firestoreDb } from './functions/src/db';", resolveDir: here, loader: 'ts' }, outfile: out, bundle: true, platform: 'node', format: 'esm', alias: { '@': `${here}src` }, external: ['firebase-admin', 'firebase-admin/*'], logLevel: 'warning' });
const { provisionOwner, firestoreDb } = await import(pathToFileURL(out).href);
const { rmSync } = await import('node:fs'); rmSync(out.replace('/service.mjs', ''), { recursive: true });
await provisionOwner({ db: firestoreDb(getFirestore()), now: () => new Date() }, { uid: u.uid, email: u.email, name: u.displayName ?? u.email }, { id: a.org, name: a.name, timeZone: a.zone });
console.log('Done. The administrator must add a second sign-in step at the next sign-in.');
process.exit(0);
