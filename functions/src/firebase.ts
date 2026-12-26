import type { Auth, DecodedIdToken } from 'firebase-admin/auth';
import type { Storage } from 'firebase-admin/storage';
import type { Principal } from './authz';
import { unauthenticated } from './errors';
import type { Files, Identity, Scanner } from './ports';

const principal = (t: DecodedIdToken): Principal => ({ uid: t.uid, email: t.email ?? '', emailVerified: t.email_verified === true, name: (t.name as string | undefined) ?? t.email ?? '', mfa: !!t.firebase?.sign_in_second_factor, authTime: t.auth_time });
const guard = async <T>(fn: () => Promise<T>): Promise<T> => {
  try { return await fn(); } catch (e) {
    const code = String((e as { code?: string }).code ?? '');
    if (/network|internal|insufficient/.test(code)) throw e; // an outage is not a sign-out
    throw unauthenticated('session_ended', 'Your session has ended. Sign in again.');
  }
};
export const firebaseIdentity = (auth: Auth): Identity => ({
  verifyIdToken: (t) => guard(async () => principal(await auth.verifyIdToken(t, true))),
  createSession: (t, ms) => guard(() => auth.createSessionCookie(t, { expiresIn: ms })),
  // `true` checks revocation and disabled accounts on every request.
  verifySession: (c) => guard(async () => principal(await auth.verifySessionCookie(c, true))),
  revokeAll: (uid) => auth.revokeRefreshTokens(uid),
});
/** Files are reached only through the API. Storage rules deny every client, and no signed URL is ever created. */
export const bucketFiles = (storage: Storage, name?: string): Files => {
  const b = () => storage.bucket(name);
  return {
    put: async (p, d, type) => { await b().file(p).save(d, { contentType: type, resumable: false, metadata: { cacheControl: 'private, no-store' } }); },
    get: async (p) => { const f = b().file(p); return (await f.exists())[0] ? (await f.download())[0] : null; },
    move: async (a, z) => { await b().file(a).copy(b().file(z)); await b().file(a).delete(); },
    del: async (prefix) => { await b().deleteFiles({ prefix, force: true }); },
  };
};
/** No scanner is connected, so every upload stays in quarantine and cannot be opened or used as evidence. */
export const noScanner: Scanner = { name: 'none', scan: async () => 'unavailable' };
/** Emulator only. Detects the standard EICAR test string, which is harmless. It is not malware protection. */
export const emulatorScanner: Scanner = { name: 'emulator-test', scan: async (d) => (d.includes('EICAR-STANDARD-ANTIVIRUS-TEST-FILE') ? 'infected' : 'clean') };
