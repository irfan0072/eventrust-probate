import { randomUUID } from 'node:crypto';
import { memoryDb, type Db } from '../src/db';
import type { Principal } from '../src/authz';
import { unauthenticated } from '../src/errors';
import { handle, type Req } from '../src/http';
import type { Files, Identity, Model, Ports, Scanner } from '../src/ports';
import { provisionOwner } from '../src/service';

export const ORIGIN = 'https://workspace.test';
/** Stands in for the sign-in provider. Emulator tests cover the real one. */
export function fakeIdentity(now: () => Date) {
  const users = new Map<string, Principal>(), sessions = new Map<string, { uid: string; exp: number }>();
  const add = (name: string, o: Partial<Principal> = {}) => { const uid = o.uid ?? `u-${name.toLowerCase().replace(/\W/g, '')}`; users.set(uid, { uid, name, email: `${name.toLowerCase().replace(/\W/g, '.')}@example.com`, emailVerified: true, mfa: true, authTime: now().getTime() / 1000, ...o }); const c = randomUUID(); sessions.set(c, { uid, exp: now().getTime() + 8 * 3600e3 }); return { uid, cookie: c }; };
  const id: Identity = {
    verifyIdToken: async (t) => { const u = users.get(t); if (!u) throw unauthenticated(); return u; }, createSession: async (t, ms) => { const c = randomUUID(); sessions.set(c, { uid: t, exp: now().getTime() + ms }); return c; },
    verifySession: async (c) => { const s = sessions.get(c); if (!s || s.exp <= now().getTime()) throw unauthenticated('session_ended', 'Your session has ended. Sign in again.'); return users.get(s.uid)!; },
    revokeAll: async (uid) => { for (const [c, s] of sessions) if (s.uid === uid) sessions.delete(c); },
  };
  return { id, add, users, signIn: (uid: string) => { const c = randomUUID(); sessions.set(c, { uid, exp: now().getTime() + 8 * 3600e3 }); return c; } };
}
export const memoryFiles = () => { const m = new Map<string, Buffer>(); const f: Files = { put: async (p, d) => { m.set(p, d); }, get: async (p) => m.get(p) ?? null, move: async (a, b) => { m.set(b, m.get(a)!); m.delete(a); }, del: async (p) => { for (const k of m.keys()) if (k.startsWith(p)) m.delete(k); } }; return { f, m }; };

export async function world(db: Db & { failNext?(n: number): void } = memoryDb(), opt: { scanner?: Scanner; model?: Model } = {}) {
  let clock = new Date('2026-12-26T15:00:00Z'); const now = () => new Date(clock), ident = fakeIdentity(now), files = memoryFiles(), logs: Record<string, unknown>[] = [], tag = randomUUID().slice(0, 8);
  const ports: Ports = { db, identity: ident.id, files: files.f, scanner: opt.scanner ?? { name: 'test', scan: async (d) => (d.includes('EICAR') ? 'infected' : 'clean') }, model: opt.model ?? null, now, origins: [ORIGIN], log: (e) => { logs.push(e); } };
  const raw = async (cookie: string | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const [p, q = ''] = path.split('?'), r: Req = { method, path: `/api/v1/${p}`, query: Object.fromEntries(new URLSearchParams(q)), body: Buffer.isBuffer(body) ? body : body === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body)), headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-evertrust-request': '1', ...(cookie ? { cookie: `__session=${cookie}` } : {}), ...headers } };
    const res = await handle(ports, r), text = res.body.toString(); let data: any = text; try { data = JSON.parse(text); } catch { /* file or CSV */ } return { status: res.status, headers: res.headers, data, text }; // eslint-disable-line
  };
  type User = { uid: string; cookie: string };
  const call = (u: User, method: string, path: string, body?: unknown) => raw(u.cookie, method, path, body);
  const must = async (u: User, method: string, path: string, body?: unknown) => { const r = await call(u, method, path, body); if (r.status !== 200) throw new Error(`${method} ${path}: ${r.status} ${r.text}`); return r.data; };
  const org = async (name: string) => { const id = `${name}-${tag}`, owner = ident.add(`${name} Owner`, { uid: `${name}-owner-${tag}` }), o = ident.users.get(owner.uid)!; await provisionOwner(ports, { uid: o.uid, email: o.email, name: o.name }, { id, name: `${name} Law (fictional)`, timeZone: 'America/Chicago' }); return { id, owner }; };
  const join = async (o: { id: string; owner: User }, name: string, role: string, estateIds: string[] = [], p: Partial<Principal> = {}) => { const u = ident.add(name, { uid: `${name.toLowerCase().replace(/\W/g, '')}-${tag}`, ...p }), i = await must(o.owner, 'POST', `orgs/${o.id}/invitations`, { role, email: ident.users.get(u.uid)!.email, name, estateIds }); await must(u, 'POST', 'invitations/accept', token(i.link)); return u; };
  const token = (link: string) => { const h = new URLSearchParams(link.split('#')[1]); return { org: h.get('org'), id: h.get('id'), token: h.get('token') }; };
  const newEstate = async (o: { id: string }, u: User, decedent = 'Harold Finch'): Promise<string> => (await must(u, 'POST', `orgs/${o.id}/estates`, { decedent, dateOfDeath: '2026-09-01', jurisdiction: 'Cook County, Illinois', court: 'Probate Division', executor: 'Nora Finch', notes: '', idempotencyKey: randomUUID() })).id;
  const get = (u: User, o: { id: string }, e: string) => must(u, 'GET', `orgs/${o.id}/estates/${e}`);
  const cmd = async (u: User, o: { id: string }, e: string, type: string, payload: object = {}, x: { rev?: number; key?: string } = {}) => { const rev = x.rev ?? (await db.get<{ rev: number }>(`orgs/${o.id}/estates/${e}`))!.rev; return call(u, 'POST', `orgs/${o.id}/estates/${e}/commands`, { type, payload, expectedRevision: rev, idempotencyKey: x.key ?? randomUUID() }); };
  const ok = async (...a: Parameters<typeof cmd>): Promise<string> => { const r = await cmd(...a); if (r.status !== 200) throw new Error(`${a[3]}: ${r.status} ${r.text}`); return r.data.recordId; };
  /** An estate with $900,000.01 to divide, three beneficiaries, and nothing blocking review. */
  const ready = async (o: { id: string; owner: User }, atty: User, exec: User, decedent?: string) => {
    const e = await newEstate(o, atty, decedent), m = await must(o.owner, 'GET', `orgs/${o.id}/members`), x = m.members.find((y: { uid: string }) => y.uid === exec.uid); await must(o.owner, 'PATCH', `orgs/${o.id}/members/${exec.uid}`, { estateIds: [...x.estateIds, e], v: x.v }); exec.cookie = ident.signIn(exec.uid);
    const doc = await ok(exec, o, e, 'document.text', { title: 'Bank statement', category: 'Bank statement', text: 'Closing balance as of November 30 was $1,000,000.01 in the estate account.' }); await ok(atty, o, e, 'document.review', { id: doc });
    const asset = await ok(exec, o, e, 'asset.save', { name: 'Estate account', category: 'Cash and savings', valueCents: 100_000_001, liquid: true, inclusion: 'included', account: '4471', evidenceIds: [doc] }); await ok(atty, o, e, 'asset.verify', { id: asset, verified: true });
    const debt = await ok(exec, o, e, 'obligation.save', { name: 'Hospital invoice', kind: 'liability', category: 'Medical', amountCents: 10_000_000, status: 'confirmed', evidenceIds: [doc] }); await ok(atty, o, e, 'obligation.verify', { id: debt, verified: true });
    const ben: Record<string, string> = {}; for (const [n, s] of [['Ada Finch', 5000], ['Ben Finch', 3000], ['Cleo Marsh', 2000]] as const) { ben[n] = await ok(exec, o, e, 'beneficiary.save', { name: n, relationship: 'Child', shareBps: s, email: `${n.toLowerCase().replace(' ', '.')}@example.com` }); await ok(atty, o, e, 'beneficiary.verify', { id: ben[n], verified: true }); }
    return { e, doc, asset, debt, ben };
  };
  const portalUser = async (o: { id: string }, atty: User, e: string, name: string, bid: string) => { const u = ident.add(name, { uid: `${name.toLowerCase().replace(/\W/g, '')}-${tag}`, mfa: false }), i = await must(atty, 'POST', `orgs/${o.id}/invitations`, { role: 'beneficiary', estateId: e, beneficiaryId: bid }); await must(u, 'POST', 'invitations/accept', token(i.link)); return u; };
  return { db, ports, ident, files, logs, raw, call, must, org, join, token, newEstate, get, cmd, ok, ready, portalUser, tick: (ms: number) => { clock = new Date(clock.getTime() + ms); }, now };
}
export type World = Awaited<ReturnType<typeof world>>;
