import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Principal } from './authz';
import { ApiError, forbidden, invalid, notFound, unauthenticated } from './errors';
import type { Ports } from './ports';
import * as s from './service';

export interface Req { method: string; path: string; query: Record<string, string>; headers: Record<string, string | undefined>; body: Buffer }
export interface Res { status: number; headers: Record<string, string>; body: string | Buffer }
export const COOKIE = '__session', SESSION_MS = 8 * 3600e3, CSRF = 'x-evertrust-request';
const JSON_LIMIT = 256 * 1024;
const cookieAttrs = 'Path=/; HttpOnly; Secure; SameSite=Strict';
const secure = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', vary: 'Cookie', 'content-security-policy': "default-src 'none'; sandbox; frame-ancestors 'none'", 'referrer-policy': 'no-referrer' };

type Handler = (c: s.Call, p: string[], r: Req) => Promise<unknown>;
const json = (r: Req): unknown => { if (r.body.length > JSON_LIMIT) throw new ApiError(413, 'too_large', 'The request is too large.'); if (!r.headers['content-type']?.startsWith('application/json')) throw new ApiError(415, 'content_type', 'Send JSON.'); try { return JSON.parse(r.body.toString('utf8')); } catch { throw invalid('The request is not valid JSON.'); } };
class Raw { constructor(readonly body: string | Buffer, readonly type: string, readonly name: string) {} }
const csv = (b: unknown, name: string) => new Raw(b as string, 'text/csv; charset=utf-8', name);
/** Every private route. Anything else under /api returns a JSON 404. */
const ROUTES: [string, string, Handler][] = [
  ['GET', 'me', (c) => s.me(c)],
  ['POST', 'invitations/accept', (c, _, r) => s.acceptInvite(c, json(r))],
  ['GET', 'orgs/:', (c, [o]) => s.orgView(c, o)],
  ['GET', 'orgs/:/members', (c, [o]) => s.members(c, o)],
  ['PATCH', 'orgs/:/members/:', (c, [o, u], r) => s.changeMember(c, o, u, json(r))],
  ['POST', 'orgs/:/invitations', (c, [o], r) => s.invite(c, o, json(r))],
  ['DELETE', 'orgs/:/invitations/:', (c, [o, i]) => s.revokeInvite(c, o, i)],
  ['GET', 'orgs/:/settings', (c, [o]) => s.getSettings(c, o)],
  ['PATCH', 'orgs/:/settings', (c, [o], r) => s.changeSettings(c, o, json(r))],
  ['GET', 'orgs/:/audit', async (c, [o], r) => (r.query.format === 'csv' ? csv(await s.audit(c, o, null, true), 'organization-audit.csv') : s.audit(c, o, null, false))],
  ['GET', 'orgs/:/jobs', (c, [o]) => s.jobs(c, o)],
  ['POST', 'orgs/:/cases/:/hold', (c, [o, e], r) => s.legalHold(c, o, e, json(r))],
  ['POST', 'orgs/:/cases/:/delete', (c, [o, e], r) => s.deleteEstate(c, o, e, json(r))],
  ['GET', 'orgs/:/portal', (c, [o]) => s.portal(c, o)],
  ['GET', 'orgs/:/estates', (c, [o]) => s.estates(c, o)],
  ['POST', 'orgs/:/estates', (c, [o], r) => s.createEstate(c, o, json(r))],
  ['GET', 'orgs/:/estates/:', (c, [o, e]) => s.estate(c, o, e)],
  ['POST', 'orgs/:/estates/:/commands', (c, [o, e], r) => s.command(c, o, e, json(r))],
  ['GET', 'orgs/:/estates/:/audit', async (c, [o, e], r) => (r.query.format === 'csv' ? csv(await s.audit(c, o, e, true), 'estate-audit.csv') : s.audit(c, o, e, false))],
  ['GET', 'orgs/:/estates/:/export', async (c, [o, e]) => csv(await s.exportEstate(c, o, e), 'estate.csv')],
  ['POST', 'orgs/:/estates/:/files', (c, [o, e], r) => { let m: unknown; try { m = JSON.parse(decodeURIComponent(r.headers['x-file-info'] ?? '')); } catch { throw invalid('The file details are missing.'); } return s.upload(c, o, e, m, r.body); }],
  ['GET', 'orgs/:/estates/:/files/:', async (c, [o, e, d]) => { const f = await s.readFile(c, o, e, d); return new Raw(f.data, f.type === 'text/plain' ? 'text/plain; charset=utf-8' : f.type, f.name); }],
  ['POST', 'orgs/:/estates/:/assistant', (c, [o, e], r) => s.ask(c, o, e, json(r))],
  ['DELETE', 'orgs/:/estates/:/assistant', (c, [o, e]) => s.forget(c, o, e)],
];
const match = (pattern: string, parts: string[]) => { const a = pattern.split('/'); if (a.length !== parts.length) return null; const out: string[] = []; for (let i = 0; i < a.length; i++) { if (a[i] === ':') { if (!/^[A-Za-z0-9_-]{1,128}$/.test(parts[i])) return null; out.push(parts[i]); } else if (a[i] !== parts[i]) return null; } return out; };
const cookie = (r: Req) => r.headers.cookie?.split(/;\s*/).find((x) => x.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

export async function handle(ports: Ports, r: Req): Promise<Res> {
  const cid = randomUUID(), t0 = Date.now(), head = { ...secure, 'x-correlation-id': cid }; let route = 'unknown', me: Principal | null = null, org = '', estateId = '';
  const done = (status: number, body: unknown, extra: Record<string, string> = {}): Res => { ports.log({ severity: status >= 500 ? 'ERROR' : 'INFO', event: 'request', cid, method: r.method, route, status, ms: Date.now() - t0, uid: me?.uid }); return { status, headers: { ...head, 'content-type': 'application/json; charset=utf-8', ...extra }, body: JSON.stringify(body) }; };
  try {
    const parts = r.path.replace(/^\/api\/v1\/?/, '').split('/').filter(Boolean);
    if (!r.path.startsWith('/api/v1/')) throw notFound();
    if (r.method !== 'GET' && r.method !== 'HEAD') { if (r.headers[CSRF] !== '1' || !r.headers.origin || !ports.origins.includes(r.headers.origin)) throw forbidden('origin', 'This request did not come from the EverTrust workspace.'); }
    if (parts.join('/') === 'session') {
      route = 'session';
      if (r.method === 'POST') {
        const p = z.strictObject({ idToken: z.string().min(20).max(8000) }).safeParse(json(r)); if (!p.success) throw unauthenticated();
        me = await ports.identity.verifyIdToken(p.data.idToken); if (ports.now().getTime() / 1000 - me.authTime > 300) throw unauthenticated('reauthenticate', 'Sign in again to continue.'); if (!me.emailVerified) throw forbidden('unverified', 'Verify your email address to continue.');
        return done(200, { ok: true }, { 'set-cookie': `${COOKIE}=${await ports.identity.createSession(p.data.idToken, SESSION_MS)}; ${cookieAttrs}; Max-Age=${SESSION_MS / 1000}` });
      }
      if (r.method === 'DELETE') { const v = cookie(r); if (v) try { me = await ports.identity.verifySession(v); await ports.identity.revokeAll(me.uid); } catch { /* already ended */ } return done(200, { ok: true }, { 'set-cookie': `${COOKIE}=; ${cookieAttrs}; Max-Age=0`, 'clear-site-data': '"cache"' }); }
      throw new ApiError(405, 'method', 'This method is not supported.');
    }
    const v = cookie(r); if (!v) throw unauthenticated(); me = await ports.identity.verifySession(v);
    const hits = ROUTES.map(([m, p, h]) => ({ m, p, h, args: match(p, parts) })).filter((x) => x.args); if (!hits.length) throw notFound(); const hit = hits.find((x) => x.m === r.method); if (!hit) throw new ApiError(405, 'method', 'This method is not supported.');
    route = `${hit.m} ${hit.p}`; org = parts[0] === 'orgs' ? parts[1] : ''; estateId = parts[2] === 'estates' || parts[2] === 'cases' ? parts[3] ?? '' : '';
    const out = await hit.h({ ports, me, cid }, hit.args!, r);
    if (out instanceof Raw) { ports.log({ severity: 'INFO', event: 'request', cid, method: r.method, route, status: 200, ms: Date.now() - t0, uid: me.uid }); return { status: 200, headers: { ...head, 'content-type': out.type, 'content-disposition': `attachment; filename="${out.name.replace(/[^\w. -]/g, '_')}"` }, body: out.body }; }
    return done(200, out);
  } catch (e) {
    const x = e instanceof ApiError ? e : new ApiError(503, 'unavailable', 'The service is not available right now. Your change was not saved. Try again.');
    if (!(e instanceof ApiError)) ports.log({ severity: 'ERROR', event: 'unhandled', cid, route, name: e instanceof Error ? e.name : 'unknown', code: (e as { code?: unknown }).code });
    // Denied requests are recorded only for people who belong to the organization, so outsiders cannot fill its log.
    if (me && org && (x.status === 403 || x.status === 404)) try { const m = await ports.db.get<{ name: string }>(`orgs/${org}/members/${me.uid}`); if (m) await s.denied(ports.db, { org, actorId: me.uid, actor: m.name, action: `Refused: ${route}`, estateId, recordType: 'request', correlationId: cid }, ports.now()); } catch { /* the response matters more */ }
    return done(x.status, { error: { code: x.code, message: x.message, correlationId: cid } }, x.code === 'signed_out' || x.code === 'session_ended' ? { 'set-cookie': `${COOKIE}=; ${cookieAttrs}; Max-Age=0` } : {});
  }
}
