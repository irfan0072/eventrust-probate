import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { Role } from '@/domain/types';
import { answer, type Answer, type SessionTurn } from '@/ai/orchestrator';
import { unsupportedFigures } from '@/ai/contract';
import { extractFields, splitSections } from '@/ai/extract';
import { totalsFor } from '@/domain/finance';
import { readiness } from '@/domain/readiness';
import { approvalChanges } from '@/domain/approval';
import { toCsv, withClock, zonedNow } from '@/domain/util';
import { authorize, MATRIX, memberPath, MFA_ROLES, type Member, type Principal } from './authz';
import { denied, redact, writeAudit, type AuditInput, type AuditRecord } from './audit';
import { COLLECTIONS, estatePath, loadEstate, saveEstate, settle, type FileInfo, type Org, type PDoc, type PEstate, type Release, type Work } from './estate';
import { COMMANDS, estateFields, isCommand, privateBlockers, putDocumentVersion, runCommand } from './commands';
import { ApiError, conflict, forbidden, invalid, notFound } from './errors';
import type { Tx } from './db';
import { newId } from './ids';
import type { Ports } from './ports';

export interface Call { ports: Ports; me: Principal; cid: string }
const hash = (t: string | Buffer) => createHash('sha256').update(t).digest('hex');
const parse = <S extends z.ZodType>(s: S, v: unknown): z.output<S> => { const r = s.safeParse(v); if (!r.success) throw invalid(r.error.issues[0].code === 'unrecognized_keys' ? 'The request contains fields that are not accepted.' : r.error.issues[0].message); return r.data; };
const idText = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'Invalid record reference.'), emailText = z.email('Enter a valid email address.').max(200).transform((v) => v.toLowerCase());
const nameText = z.string().trim().min(1, 'Enter a name.').max(120), key = z.string().regex(/^[A-Za-z0-9_-]{8,80}$/, 'Send a valid idempotency key.');
const base = (c: Call, org: string, name = c.me.name): Pick<AuditInput, 'org' | 'actorId' | 'actor' | 'correlationId'> => ({ org, actorId: c.me.uid, actor: name, correlationId: c.cid });
const cloneWork = (w: Work): Work => structuredClone(w);

/** A repeated key returns the first result. The same key with different content is refused. */
async function once<T>(t: Tx, org: string, uid: string, k: string, body: unknown): Promise<{ hit?: T; save(r: T): void }> {
  const path = `orgs/${org}/idempotency/${uid}_${k}`, digest = hash(JSON.stringify(body)), old = await t.get<{ digest: string; result: T }>(path);
  if (old && old.digest !== digest) throw conflict('key_reused', 'This request key was already used for a different change.');
  return { hit: old?.result, save: (result) => t.set(path, { digest, result: result as object, at: new Date().toISOString() }) };
}
/** Shared counter, so limits hold across server instances. */
async function spend(c: Call, name: string, limit: number, windowMs: number) {
  const slot = Math.floor(c.ports.now().getTime() / windowMs), path = `quotas/${name}_${slot}`;
  await c.ports.db.tx(async (t) => { const n = (await t.get<{ n: number }>(path))?.n ?? 0; if (n >= limit) throw new ApiError(429, 'limit', 'Too many requests. Try again later.'); t.set(path, { n: n + 1, expiresAt: new Date((slot + 2) * windowMs).toISOString() }); });
}

// ---------- organization ----------
export async function me(c: Call) {
  const list = (await c.ports.db.get<{ orgIds: string[] }>(`userOrgs/${c.me.uid}`))?.orgIds ?? [];
  const orgs = (await Promise.all(list.map(async (id) => { const [m, o] = await Promise.all([c.ports.db.get<Member>(memberPath(id, c.me.uid)), c.ports.db.get<Org>(`orgs/${id}`)]); return m && o && m.status !== 'removed' ? { id, name: o.name, role: m.role, status: m.status, mfaRequired: MFA_ROLES.has(m.role) && !c.me.mfa } : null; }))).filter((x) => x !== null);
  return { user: { id: c.me.uid, name: c.me.name, email: c.me.email, mfa: c.me.mfa }, orgs };
}
export async function orgView(c: Call, org: string) {
  const m = await c.ports.db.get<Member>(memberPath(org, c.me.uid)); if (!m) throw notFound('This workspace was not found.');
  await authorize(c.ports.db, c.me, org, [...MATRIX[m.role]][0]);
  const o = (await c.ports.db.get<Org>(`orgs/${org}`))!;
  return { id: org, name: o.name, role: m.role, memberId: m.uid, permissions: [...MATRIX[m.role]], timeZone: o.timeZone, assistant: { mode: o.externalAi && o.aiApproval && c.ports.model ? 'Live AI' : 'Local Rules' }, fileScanning: c.ports.scanner.name !== 'none' };
}
export async function members(c: Call, org: string) {
  await authorize(c.ports.db, c.me, org, 'org.members');
  const [ms, inv, es] = await Promise.all([c.ports.db.list<Member>(`orgs/${org}/members`), c.ports.db.list<Invitation>(`orgs/${org}/invitations`), c.ports.db.list<PEstate>(`orgs/${org}/estates`)]);
  return { members: ms.map((m) => ({ uid: m.uid, name: m.name, email: m.email, role: m.role, status: m.status, estateIds: m.estateIds, owner: !!m.owner, v: m.v })), invitations: inv.map(publicInvite(c.ports.now())),
    cases: es.map((e) => ({ id: e.id, caseId: e.caseId, closed: !!e.closedAt, closedAt: e.closedAt, hold: !!e.legalHold?.on })) };
}
const memberChange = z.strictObject({ role: z.enum(['attorney', 'executor', 'admin']).optional(), status: z.enum(['active', 'suspended', 'removed']).optional(), estateIds: z.array(idText).max(500).optional(), v: z.number().int() });
export async function changeMember(c: Call, org: string, uid: string, body: unknown) {
  const p = parse(memberChange, body);
  await c.ports.db.tx(async (t) => {
    const actor = await authorize(t, c.me, org, 'org.members'), all = await t.list<Member>(`orgs/${org}/members`), m = all.find((x) => x.uid === uid), es = p.estateIds ? await t.list(`orgs/${org}/estates`) : [], uo = await t.get<{ orgIds: string[] }>(`userOrgs/${uid}`);
    if (!m) throw notFound('This member was not found.'); if (uid === c.me.uid) throw forbidden('self', 'Another administrator must change your access.');
    if (m.v !== p.v) throw conflict('stale', 'This member was changed by someone else. Reload and try again.');
    if (m.role === 'beneficiary' && (p.role || p.estateIds)) throw invalid('A beneficiary keeps the access from the invitation. Remove it and invite again.');
    if (p.estateIds?.some((id) => !es.some((e) => e.id === id))) throw invalid('A case was not found.');
    const admins = all.filter((x) => x.role === 'admin' && x.status === 'active' && x.uid !== uid); if (m.role === 'admin' && !admins.length) throw conflict('last_admin', 'Keep at least one active administrator.');
    const next: Member = { ...m, role: p.role ?? m.role, status: p.status ?? m.status, estateIds: p.status === 'removed' ? [] : p.role === 'admin' ? [] : p.estateIds ?? m.estateIds, beneficiaryIds: p.status === 'removed' ? {} : m.beneficiaryIds, updatedAt: c.ports.now().toISOString(), v: m.v + 1 };
    t.set(memberPath(org, uid), next); if (p.status === 'removed') t.set(`userOrgs/${uid}`, { orgIds: (uo?.orgIds ?? []).filter((x) => x !== org) });
    writeAudit(t, { ...base(c, org, actor.name), action: p.status === 'removed' ? 'Member removed' : p.status === 'suspended' ? 'Member suspended' : 'Member access changed', recordType: 'member', recordId: uid, detail: `${m.role}/${m.status} to ${next.role}/${next.status}` }, c.ports.now());
  });
  // Membership is checked on every request, so access has already ended. This also ends open sessions.
  if ((p.status && p.status !== 'active') || p.role) await c.ports.identity.revokeAll(uid);
  return { ok: true };
}
const settingsInput = z.strictObject({ name: nameText.optional(), timeZone: z.string().max(60).refine((v) => { try { new Intl.DateTimeFormat('en-US', { timeZone: v }); return true; } catch { return false; } }, 'Enter a valid time zone.').optional(), reminderDays: z.number().int().min(1).max(60).optional(), retentionDays: z.number().int().min(30).max(36500).optional(),
  policy: z.strictObject({ requireEvidence: z.boolean(), requireBeneficiaryVerification: z.boolean(), requireObligationVerification: z.boolean() }).optional(), externalAi: z.strictObject({ enabled: z.boolean(), acceptPolicy: z.literal('evertrust-ai-processing-1').optional() }).optional(), v: z.number().int() });
export async function getSettings(c: Call, org: string) { await authorize(c.ports.db, c.me, org, 'org.settings'); const o = (await c.ports.db.get<Org>(`orgs/${org}`))!; return { ...o, modelConfigured: !!c.ports.model, scanner: c.ports.scanner.name }; }
export async function changeSettings(c: Call, org: string, body: unknown) {
  const p = parse(settingsInput, body), at = c.ports.now();
  const changed = await c.ports.db.tx(async (t) => {
    const a = await authorize(t, c.me, org, 'org.settings'), o = (await t.get<Org>(`orgs/${org}`))!; if (o.v !== p.v) throw conflict('stale', 'Settings were changed by someone else. Reload and try again.');
    if (p.externalAi?.enabled && !p.externalAi.acceptPolicy) throw invalid('Accept the processing policy before you turn on external AI.');
    const policy = p.policy ? { ...o.policy, ...p.policy } : o.policy, diff = JSON.stringify(policy) !== JSON.stringify(o.policy);
    t.set(`orgs/${org}`, { ...o, name: p.name ?? o.name, timeZone: p.timeZone ?? o.timeZone, reminderDays: p.reminderDays ?? o.reminderDays, retentionDays: p.retentionDays ?? o.retentionDays, policy: diff ? { ...policy, version: o.policy.version + 1 } : o.policy, v: o.v + 1, ...(p.externalAi ? { externalAi: p.externalAi.enabled, aiApproval: p.externalAi.enabled ? { by: a.uid, at: at.toISOString(), policy: p.externalAi.acceptPolicy! } : null } : {}) });
    writeAudit(t, { ...base(c, org, a.name), action: 'Settings changed', recordType: 'organization', recordId: org, detail: Object.keys(p).filter((k) => k !== 'v').join(', ') }, at); return diff;
  });
  if (changed) for (const e of await c.ports.db.list(`orgs/${org}/estates`)) await refresh(c.ports, org, e.id, { id: c.me.uid, name: c.me.name }, c.cid);
  return { ok: true };
}

// ---------- invitations ----------
export interface Invitation { id: string; email: string; name: string; role: Role; estateIds: string[]; beneficiaryId: string; tokenHash: string; status: 'pending' | 'accepted' | 'revoked'; expiresAt: string; createdAt: string; createdBy: string }
const publicInvite = (now: Date) => (i: Invitation) => ({ id: i.id, email: i.email, name: i.name, role: i.role, estateIds: i.estateIds, status: i.status === 'pending' && i.expiresAt <= now.toISOString() ? 'expired' : i.status, expiresAt: i.expiresAt });
const INVITE_HOURS = 72;
const inviteInput = z.discriminatedUnion('role', [
  z.strictObject({ role: z.enum(['attorney', 'executor', 'admin']), email: emailText, name: nameText, estateIds: z.array(idText).max(500).default([]) }),
  z.strictObject({ role: z.literal('beneficiary'), estateId: idText, beneficiaryId: idText }),
]);
export async function invite(c: Call, org: string, body: unknown) {
  const p = parse(inviteInput, body), at = c.ports.now(), token = randomBytes(32).toString('base64url'), id = randomUUID();
  const made = await c.ports.db.tx(async (t) => {
    let i: Invitation; const common = { id, tokenHash: hash(token), status: 'pending' as const, createdAt: at.toISOString(), createdBy: c.me.uid, expiresAt: new Date(at.getTime() + INVITE_HOURS * 3600e3).toISOString() };
    let actor: Member;
    if (p.role === 'beneficiary') {
      actor = await authorize(t, c.me, org, 'beneficiary.invite', p.estateId); const b = await t.get<{ name: string; email: string; verified: boolean }>(`${estatePath(org, p.estateId)}/beneficiaries/${p.beneficiaryId}`);
      if (!b) throw notFound('The beneficiary was not found.'); if (!b.verified) throw conflict('recipient', `Verify ${b.name}'s identity first.`); if (!b.email) throw conflict('recipient', `Record an email address for ${b.name} first.`);
      i = { ...common, email: b.email.toLowerCase(), name: b.name, role: 'beneficiary', estateIds: [p.estateId], beneficiaryId: p.beneficiaryId };
    } else {
      actor = await authorize(t, c.me, org, 'org.members'); const es = await t.list(`orgs/${org}/estates`); if (p.estateIds.some((x) => !es.some((e) => e.id === x))) throw invalid('A case was not found.');
      i = { ...common, email: p.email, name: p.name, role: p.role, estateIds: p.role === 'admin' ? [] : p.estateIds, beneficiaryId: '' };
    }
    const old = (await t.list<Invitation>(`orgs/${org}/invitations`)).filter((x) => x.email === i.email && x.status === 'pending');
    old.forEach((x) => t.set(`orgs/${org}/invitations/${x.id}`, { ...x, status: 'revoked' })); t.set(`orgs/${org}/invitations/${id}`, i);
    writeAudit(t, { ...base(c, org, actor.name), action: 'Invitation created', recordType: 'invitation', recordId: id, estateId: p.role === 'beneficiary' ? p.estateId : '', detail: i.role }, at); return i;
  });
  // The fragment is never sent to a server, so the token stays out of request logs. It is shown once and only its hash is stored.
  return { invitation: publicInvite(at)(made), link: `/invite#org=${org}&id=${id}&token=${token}` };
}
export async function revokeInvite(c: Call, org: string, id: string) {
  await c.ports.db.tx(async (t) => { const a = await authorize(t, c.me, org, 'org.members'), i = await t.get<Invitation>(`orgs/${org}/invitations/${id}`); if (!i) throw notFound('The invitation was not found.'); if (i.status !== 'pending') throw conflict('status', 'This invitation is no longer open.'); t.set(`orgs/${org}/invitations/${id}`, { ...i, status: 'revoked' }); writeAudit(t, { ...base(c, org, a.name), action: 'Invitation revoked', recordType: 'invitation', recordId: id }, c.ports.now()); });
  return { ok: true };
}
export async function acceptInvite(c: Call, body: unknown) {
  const p = parse(z.strictObject({ org: idText, id: idText, token: z.string().min(20).max(100) }), body), at = c.ports.now(); await spend(c, `accept_${c.me.uid}`, 20, 3600e3);
  // One message for every failure, so a caller cannot learn which part was wrong.
  const no = () => new ApiError(410, 'invitation', 'This invitation is not valid. It may have expired, been used, or been sent to a different email address.');
  return c.ports.db.tx(async (t) => {
    const path = `orgs/${p.org}/invitations/${p.id}`, i = await t.get<Invitation>(path), old = await t.get<Member>(memberPath(p.org, c.me.uid)), uo = await t.get<{ orgIds: string[] }>(`userOrgs/${c.me.uid}`);
    if (!i || i.status !== 'pending' || i.expiresAt <= at.toISOString() || !timingSafeEqual(Buffer.from(i.tokenHash), Buffer.from(hash(p.token))) || i.email !== c.me.email.toLowerCase() || !c.me.emailVerified) throw no();
    if (old?.status === 'suspended') throw forbidden('suspended', 'Your access is suspended. Contact your organization administrator.');
    if (old?.status === 'active' && (old.role !== 'beneficiary' || i.role !== 'beneficiary')) throw conflict('member', 'You already have access to this workspace. Ask an administrator to change it.');
    const keep = old?.status === 'active' ? old : null, es = [...new Set([...(keep?.estateIds ?? []), ...i.estateIds])];
    const m: Member = { uid: c.me.uid, email: i.email, name: i.name, role: i.role, status: 'active', estateIds: es, beneficiaryIds: { ...(keep?.beneficiaryIds ?? {}), ...(i.beneficiaryId ? { [i.estateIds[0]]: i.beneficiaryId } : {}) }, createdAt: old?.createdAt ?? at.toISOString(), updatedAt: at.toISOString(), v: (old?.v ?? 0) + 1 };
    t.set(memberPath(p.org, c.me.uid), m); t.set(path, { ...i, status: 'accepted' }); t.set(`userOrgs/${c.me.uid}`, { orgIds: [...new Set([...(uo?.orgIds ?? []), p.org])] });
    writeAudit(t, { ...base(c, p.org, i.name), action: 'Invitation accepted', recordType: 'member', recordId: c.me.uid, detail: i.role }, at); return { org: p.org, role: i.role };
  });
}
/** First owner. Only the operator script calls this. No HTTP route reaches it. */
export async function provisionOwner(ports: Ports, user: { uid: string; email: string; name: string }, org: { id: string; name: string; timeZone: string }) {
  const at = ports.now();
  await ports.db.tx(async (t) => {
    if (await t.get(`orgs/${org.id}`)) throw conflict('exists', 'This organization already exists.'); const uo = await t.get<{ orgIds: string[] }>(`userOrgs/${user.uid}`);
    const o: Org = { name: org.name, timeZone: org.timeZone, policy: { requireEvidence: true, requireBeneficiaryVerification: true, requireObligationVerification: true, requireMessageReview: true, version: 1 }, reminderDays: 7, retentionDays: 2555, externalAi: false, aiApproval: null, v: 1, createdAt: at.toISOString() };
    const m: Member = { uid: user.uid, email: user.email.toLowerCase(), name: user.name, role: 'admin', status: 'active', estateIds: [], beneficiaryIds: {}, owner: true, createdAt: at.toISOString(), updatedAt: at.toISOString(), v: 1 };
    t.set(`orgs/${org.id}`, o); t.set(memberPath(org.id, user.uid), m); t.set(`userOrgs/${user.uid}`, { orgIds: [...new Set([...(uo?.orgIds ?? []), org.id])] });
    writeAudit(t, { org: org.id, actorId: 'operator', actor: 'Trusted operator', action: 'Organization created', recordType: 'organization', recordId: org.id, correlationId: randomUUID() }, at);
  });
}

// ---------- estates ----------
export async function estates(c: Call, org: string) {
  const m = await authorize(c.ports.db, c.me, org, 'estate.view'), list = await Promise.all(m.estateIds.map((id) => loadEstate(c.ports.db, org, id)));
  return { estates: list.filter((w) => !!w).map((w) => { const t = totalsFor(w.state, w.estate.id); return { id: w.estate.id, caseId: w.estate.caseId, name: w.estate.name, stage: w.estate.stage, updatedAt: w.estate.updatedAt, distributableCents: t.distributableCents, insolvent: t.insolvent, blockers: privateBlockers(w).length, openTasks: w.state.tasks.filter((x) => x.status !== 'done').length, approval: w.state.approvals[0]?.status ?? 'Draft' }; }) };
}
export async function createEstate(c: Call, org: string, body: unknown) {
  const p = parse(z.strictObject({ ...estateFields, idempotencyKey: key }), body), at = c.ports.now(), id = newId();
  return c.ports.db.tx(async (t) => {
    const m = await authorize(t, c.me, org, 'estate.create'), k = await once<{ id: string }>(t, org, c.me.uid, p.idempotencyKey, p), o = (await t.get<Org>(`orgs/${org}`))!, seq = ((await t.get<{ n: number }>(`orgs/${org}/meta/cases`))?.n ?? 0) + 1; if (k.hit) return k.hit;
    const { idempotencyKey: _, ...f } = p, now = at.toISOString();
    const e: PEstate = { ...f, id, caseId: `ET-${at.getUTCFullYear()}-${String(seq).padStart(4, '0')}`, name: `Estate of ${f.decedent}`, attorney: m.name, stage: 'Intake', createdAt: now, updatedAt: now, rev: 0, counselNotes: '', legalHold: null, closedAt: null };
    const w = blank(o, e), before = cloneWork(w), log: AuditInput[] = []; settle(w, { id: m.uid, name: m.name }, log, { org, correlationId: c.cid }, at); saveEstate(t, org, before, w);
    t.set(`orgs/${org}/meta/cases`, { n: seq }); t.set(memberPath(org, m.uid), { ...m, estateIds: [...m.estateIds, id], v: m.v + 1 });
    writeAudit(t, { ...base(c, org, m.name), estateId: id, action: 'Estate created', recordType: 'estate', recordId: id, detail: e.caseId }, at); const r = { id }; k.save(r); return r;
  });
}
const blank = (org: Org, estate: PEstate): Work => ({ org, estate, messages: [], releases: [], ruleKeys: [], state: { version: 1, seededAt: '', role: 'attorney', estateId: estate.id, estates: [estate], assets: [], obligations: [], beneficiaries: [], documents: [], tasks: [], filings: [], messages: [], scenarios: [], approvals: [], findings: [], runs: [], memory: [], knowledge: [], drafts: [], ruleLog: [], audit: [],
  settings: { reminderDays: org.reminderDays, policy: org.policy, retentionDays: org.retentionDays, localOnly: true, externalConsent: false, organization: org.name, rules: { intakeChecklist: true, missingEvidence: true, reminders: true, overdueCritical: true, valuationConflict: true, recalculate: true, invalidShares: true, unlockDependents: true, simulatedOutbox: true }, agents: { intake: true, evidence: true, timeline: true, financial: true, communication: true, governance: true } } } });

const need = (w: Work | null): Work => { if (!w) throw notFound('This estate was not found.'); return w; };
/** Everything one staff member may see about an assigned estate. Fields outside the role are removed here, not in the browser. */
function view(w: Work, m: Member, at: Date) {
  return withClock(zonedNow(w.org.timeZone, at), () => {
    const { counselNotes, ...estate } = w.estate, s = w.state, a = s.approvals[0];
    return { revision: w.estate.rev, permissions: [...MATRIX[m.role]], estate: m.role === 'attorney' ? { ...estate, counselNotes } : estate, assets: s.assets, obligations: s.obligations, beneficiaries: s.beneficiaries, documents: (s.documents as PDoc[]).map(({ file, ...d }) => ({ ...d, ...(file ? { file: { state: file.state, name: file.name, type: file.type, size: file.size } } : {}) })), tasks: s.tasks, filings: s.filings, scenarios: s.scenarios, findings: s.findings, messages: w.messages, releases: w.releases.map(({ body: _, ...r }) => r),
      totals: totalsFor(s, w.estate.id), blockers: privateBlockers(w).map(({ code, message }) => ({ code, message })), readiness: { score: readiness(s, w.estate.id).score, parts: readiness(s, w.estate.id).parts.map((p) => ({ label: p.label, weight: p.weight, score: p.score, missing: p.missing.map((x) => x.text) })) },
      approval: a ? { status: a.status, fingerprint: a.fingerprint, distributableCents: a.distributableCents, requestedBy: a.requestedBy, requestedById: a.requestedById, requestedAt: a.requestedAt, approvedBy: a.approvedBy, approvedAt: a.approvedAt, note: a.note, invalidatedReason: a.invalidatedReason, history: a.history ?? [], stale: a.status !== 'Draft' && approvalChanges(s, a).length > 0 } : { status: 'Draft', history: [] } };
  });
}
export async function estate(c: Call, org: string, id: string) { const m = await authorize(c.ports.db, c.me, org, 'estate.view', id); return view(need(await loadEstate(c.ports.db, org, id)), m, c.ports.now()); }

const commandInput = z.strictObject({ type: z.string().max(60), payload: z.record(z.string(), z.unknown()), expectedRevision: z.number().int().min(0), idempotencyKey: key });
export async function command(c: Call, org: string, id: string, body: unknown) {
  const p = parse(commandInput, body), at = c.ports.now(); if (!isCommand(p.type)) throw invalid('This action is not supported.'); const type = p.type;
  return c.ports.db.tx(async (t) => {
    const m = await authorize(t, c.me, org, COMMANDS[type].need, id), k = await once<{ revision: number; recordId: string }>(t, org, c.me.uid, p.idempotencyKey, { ...p, id }), w = need(await loadEstate(t, org, id)); if (k.hit) return k.hit;
    if (w.estate.rev !== p.expectedRevision) throw conflict('stale', 'Someone else changed this estate. Your change was not saved. The latest records are shown now. Check them, then save again.');
    const before = cloneWork(w), who = { id: m.uid, name: m.name }, log = runCommand(type, w, p.payload, who, at.toISOString()), extra: AuditInput[] = [];
    settle(w, who, extra, { org, correlationId: c.cid }, at); saveEstate(t, org, before, w);
    writeAudit(t, { ...base(c, org, m.name), estateId: id, action: log.action, recordType: log.recordType, recordId: log.recordId, detail: log.detail }, at); extra.forEach((x) => writeAudit(t, x, at));
    const r = { revision: w.estate.rev, recordId: log.recordId }; k.save(r); return r;
  });
}
/** Re-runs the rules on one estate. Safe to repeat: rule keys stop duplicate tasks and reminders. */
export async function refresh(ports: Ports, org: string, id: string, who: { id: string; name: string }, cid: string) {
  const at = ports.now();
  return ports.db.tx(async (t) => { const w = await loadEstate(t, org, id); if (!w || w.estate.stage === 'Completed') return false; const before = cloneWork(w), extra: AuditInput[] = []; settle(w, who, extra, { org, correlationId: cid }, at); const sig = (x: Work) => JSON.stringify([x.state.tasks, x.state.findings, x.state.approvals, x.releases, x.ruleKeys]); if (sig(before) === sig(w)) return false; saveEstate(t, org, before, w); extra.forEach((x) => writeAudit(t, x, at)); return true; });
}
export interface Job { id: string; org: string; estateId: string; day: string; status: 'done' | 'failed'; attempts: number; error: string; at: string }
export async function dailyRun(ports: Ports) {
  const out = { done: 0, failed: 0, skipped: 0 };
  for (const o of await ports.db.list<Org>('orgs')) for (const e of await ports.db.list<PEstate>(`orgs/${o.id}/estates`)) {
    const n = zonedNow(o.timeZone, ports.now()), day = `${n.getFullYear()}-${n.getMonth() + 1}-${n.getDate()}`, path = `orgs/${o.id}/jobs/${day}_${e.id}`, old = await ports.db.get<Job>(path);
    if (old?.status === 'done' || (old?.attempts ?? 0) >= 5) { out.skipped++; continue; }
    let error = ''; try { await refresh(ports, o.id, e.id, { id: 'system', name: 'Scheduled reminder job' }, `job-${day}-${e.id}`); } catch { error = 'The reminder run failed. It will be tried again.'; }
    try { await ports.db.tx(async (t) => t.set(path, { org: o.id, estateId: e.id, day, status: error ? 'failed' : 'done', attempts: (old?.attempts ?? 0) + 1, error, at: ports.now().toISOString() })); } catch { error ||= 'status'; }
    if (error) { out.failed++; ports.log({ severity: 'ERROR', event: 'reminder_job_failed', org: o.id, estate: e.id }); } else out.done++;
  }
  return out;
}
export async function jobs(c: Call, org: string) { await authorize(c.ports.db, c.me, org, 'org.audit'); return { jobs: await c.ports.db.latest<Job>(`orgs/${org}/jobs`, undefined, 100) }; }

// ---------- files ----------
export const MAX_FILE = 5 * 1024 * 1024;
const fileMeta = z.strictObject({ id: idText.optional(), title: z.string().trim().min(1, 'Enter a document title.').max(200), category: z.string().trim().min(1).max(60), name: z.string().trim().min(1).max(200), expectedRevision: z.number().int().min(0) });
function sniff(b: Buffer): 'application/pdf' | 'text/plain' {
  if (b.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  try { const t = new TextDecoder('utf-8', { fatal: true }).decode(b); if (!/[\0-\x08\x0e-\x1f]/.test(t)) return 'text/plain'; } catch { /* binary */ }
  throw new ApiError(415, 'file_type', 'Upload a PDF or a plain text file. For another format, add the text by hand.');
}
export async function upload(c: Call, org: string, id: string, meta: unknown, data: Buffer) {
  const p = parse(fileMeta, meta), db = c.ports.db, at = c.ports.now(), m0 = await authorize(db, c.me, org, 'document.add', id); if (!data.length) throw invalid('The file is empty.'); if (data.length > MAX_FILE) throw new ApiError(413, 'too_large', 'Files can be up to 5 MB.');
  const type = sniff(data), sha = hash(data), docId = p.id ?? newId(), slot = randomUUID(), path = `quarantine/${org}/${id}/${docId}/${slot}`, name = p.name.replace(/[^\w. -]/g, '_'); await spend(c, `upload_${org}`, 200, 86400e3);
  await c.ports.files.put(path, data, type);
  let verdict: 'clean' | 'infected' | 'unavailable' = 'unavailable'; try { verdict = await c.ports.scanner.scan(data, name); } catch { c.ports.log({ severity: 'ERROR', event: 'scan_failed', cid: c.cid }); }
  const clean = `files/${org}/${id}/${docId}/${slot}`; if (verdict === 'clean') await c.ports.files.move(path, clean); if (verdict === 'infected') await c.ports.files.del(path);
  const file: FileInfo = { state: verdict === 'clean' ? 'clean' : verdict === 'infected' ? 'rejected' : 'quarantined', name, type, size: data.length, sha256: sha, path: verdict === 'clean' ? clean : path };
  const r = await db.tx(async (t) => {
    const m = await authorize(t, c.me, org, 'document.add', id), w = need(await loadEstate(t, org, id)), old = p.id ? (w.state.documents as PDoc[]).find((d) => d.id === p.id) : undefined;
    if (p.id && !old) throw notFound('The document was not found.'); if (w.estate.stage === 'Completed') throw conflict('closed', 'This estate is closed. Reopen it to make changes.'); if (w.estate.rev !== p.expectedRevision) throw conflict('stale', 'Someone else changed this estate. Your file was not added. Reload and try again.');
    const before = cloneWork(w), who = { id: m.uid, name: m.name }, extra: AuditInput[] = [], sections = verdict === 'clean' && type === 'text/plain' ? splitSections(data.toString('utf8').slice(0, 120_000)) : [];
    // A file that has not passed scanning counts as missing, so it cannot support an approval.
    const d = putDocumentVersion({ w, who, now: at.toISOString() }, old ?? undefined, { id: docId, title: p.title, category: p.category, hash: sha, status: verdict === 'clean' ? 'received' : 'missing', source: 'Uploaded file', sections, fields: extractFields(sections), valuations: [], file } as never);
    settle(w, who, extra, { org, correlationId: c.cid }, at); saveEstate(t, org, before, w);
    writeAudit(t, { ...base(c, org, m.name), estateId: id, action: verdict === 'clean' ? 'File added' : verdict === 'infected' ? 'File rejected by scanner' : 'File held in quarantine', recordType: 'document', recordId: docId, result: verdict === 'infected' ? 'failed' : 'success', detail: `${p.title}, version ${d.version}` }, at); extra.forEach((x) => writeAudit(t, x, at)); return { revision: w.estate.rev, recordId: docId, state: file.state, textRead: sections.length > 0 };
  }).catch(async (e) => { await c.ports.files.del(file.path).catch(() => undefined); throw e; });
  void m0; return r;
}
export async function readFile(c: Call, org: string, id: string, docId: string) {
  const m = await authorize(c.ports.db, c.me, org, 'estate.view', id), d = await c.ports.db.get<PDoc>(`${estatePath(org, id)}/documents/${docId}`); if (!d?.file || d.file.state !== 'clean') throw notFound('This file is not available.');
  const data = await c.ports.files.get(d.file.path); if (!data || hash(data) !== d.file.sha256) throw notFound('This file is not available.');
  await c.ports.db.tx(async (t) => writeAudit(t, { ...base(c, org, m.name), estateId: id, action: 'File opened', recordType: 'document', recordId: docId }, c.ports.now())); return { data, type: d.file.type, name: d.file.name };
}

// ---------- audit, export, retention ----------
const auditRows = (l: Partial<AuditRecord>[]) => toCsv([['Time', 'Actor', 'Action', 'Record type', 'Record', 'Result', 'Correlation ID', 'Detail'], ...l.map((a) => [a.at, a.actor, a.action, a.recordType, a.recordId, a.result, a.correlationId, a.detail ?? ''])]);
export async function audit(c: Call, org: string, estateId: string | null, csv: boolean) {
  const m = await authorize(c.ports.db, c.me, org, estateId ? 'estate.audit' : 'org.audit', estateId ?? undefined), all = await c.ports.db.latest<AuditRecord>(`orgs/${org}/audit`, estateId ? ['estateId', estateId] : undefined, csv ? 5000 : 200), list = all.map((a) => (estateId ? a : redact(a)));
  if (!csv) return { events: list }; await c.ports.db.tx(async (t) => writeAudit(t, { ...base(c, org, m.name), estateId: estateId ?? '', action: 'Audit exported', recordType: 'audit' }, c.ports.now())); return auditRows(list);
}
export async function exportEstate(c: Call, org: string, id: string) {
  const m = await authorize(c.ports.db, c.me, org, 'estate.export', id), w = need(await loadEstate(c.ports.db, org, id)), t = totalsFor(w.state, id), d = (n: number) => (n / 100).toFixed(2);
  await c.ports.db.tx(async (x) => writeAudit(x, { ...base(c, org, m.name), estateId: id, action: 'Estate exported', recordType: 'estate', recordId: id }, c.ports.now()));
  return toCsv([['Case', w.estate.caseId], ['Estate', w.estate.name], ['Stage', w.estate.stage], [], ['Record', 'Name', 'Category', 'Amount (USD)', 'Status', 'Verified'], ...w.state.assets.map((a) => ['Asset', a.name, a.category, d(a.valueCents), a.inclusion, a.verified ? 'Yes' : 'No']), ...w.state.obligations.map((o) => [o.kind, o.name, o.category, d(o.amountCents), o.status, o.verified ? 'Yes' : 'No']), [], ['Distributable projection', '', '', d(t.distributableCents)], ['Available cash after obligations', '', '', d(t.liquidAfterObligationsCents)], [], ['Beneficiary', 'Relationship', 'Share %', 'Projected amount (USD)'], ...w.state.beneficiaries.map((b) => [b.name, b.relationship, d(b.shareBps), d(t.allocations.find((a) => a.beneficiaryId === b.id)!.cents)])]);
}
export async function legalHold(c: Call, org: string, id: string, body: unknown) {
  const p = parse(z.strictObject({ on: z.boolean(), reason: z.string().trim().min(1, 'Enter a reason.').max(500) }), body), at = c.ports.now();
  await c.ports.db.tx(async (t) => { const m = await authorize(t, c.me, org, 'org.retention'), e = await t.get<PEstate>(estatePath(org, id)); if (!e) throw notFound('This case was not found.'); t.set(estatePath(org, id), { ...e, legalHold: { ...p, by: m.uid, at: at.toISOString() }, rev: e.rev + 1 }); writeAudit(t, { ...base(c, org, m.name), estateId: id, action: p.on ? 'Legal hold placed' : 'Legal hold released', recordType: 'estate', recordId: id, detail: p.reason }, at); }); return { ok: true };
}
export async function deleteEstate(c: Call, org: string, id: string, body: unknown) {
  const p = parse(z.strictObject({ confirmCaseId: z.string().max(40) }), body), at = c.ports.now(), root = estatePath(org, id);
  await c.ports.db.tx(async (t) => {
    const m = await authorize(t, c.me, org, 'org.retention'), e = await t.get<PEstate>(root), o = (await t.get<Org>(`orgs/${org}`))!, ms = await t.list<Member>(`orgs/${org}/members`), subs = await Promise.all(COLLECTIONS.map((x) => t.list(`${root}/${x}`)));
    if (!e) throw notFound('This case was not found.'); if (p.confirmCaseId !== e.caseId) throw invalid('Type the exact case ID to confirm.'); if (e.legalHold?.on) throw conflict('hold', 'This case is on legal hold and cannot be deleted.');
    if (!e.closedAt || new Date(e.closedAt).getTime() + o.retentionDays * 86400e3 > at.getTime()) throw conflict('retention', 'This case is still inside its retention period.');
    subs.forEach((l, i) => l.forEach((x) => t.del(`${root}/${COLLECTIONS[i]}/${x.id}`))); t.del(root); ms.filter((x) => x.estateIds.includes(id)).forEach((x) => { const { [id]: _, ...b } = x.beneficiaryIds; t.set(memberPath(org, x.uid), { ...x, estateIds: x.estateIds.filter((y) => y !== id), beneficiaryIds: b, v: x.v + 1 }); });
    writeAudit(t, { ...base(c, org, m.name), estateId: id, action: 'Estate deleted after retention', recordType: 'estate', recordId: id, detail: e.caseId }, at);
  });
  await c.ports.files.del(`files/${org}/${id}/`); await c.ports.files.del(`quarantine/${org}/${id}/`); return { ok: true };
}

// ---------- beneficiary portal ----------
export async function portal(c: Call, org: string) {
  const m = await authorize(c.ports.db, c.me, org, 'release.view');
  const cases = await Promise.all(m.estateIds.map(async (id) => {
    const bid = m.beneficiaryIds[id], root = estatePath(org, id), [e, b] = await Promise.all([c.ports.db.get<PEstate>(root), bid ? c.ports.db.get<{ name: string; email: string; verified: boolean }>(`${root}/beneficiaries/${bid}`) : null]);
    // The link must still point at a verified beneficiary with the signed-in address.
    if (!e || !b || !b.verified || b.email.toLowerCase() !== c.me.email.toLowerCase()) return null;
    const rs = await c.ports.db.list<Release>(`${root}/releases`, ['beneficiaryId', bid]);
    return { id, name: e.name, items: rs.filter((r) => r.status === 'current').sort((x, y) => y.at.localeCompare(x.at)).map((r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, at: r.at, by: r.by, cents: r.cents, shareBps: r.shareBps })) };
  }));
  return { cases: cases.filter((x) => x !== null) };
}

// ---------- assistant ----------
interface Memory { turns: SessionTurn[]; at: string }
const memoryPath = (org: string, id: string, uid: string) => `${estatePath(org, id)}/assistant/${uid}`;
export async function ask(c: Call, org: string, id: string, body: unknown): Promise<Omit<Answer, 'actions'>> {
  const { question } = parse(z.strictObject({ question: z.string().trim().min(1, 'Enter a question.').max(600) }), body); await authorize(c.ports.db, c.me, org, 'assistant.ask', id);
  await spend(c, `ask_${org}_${c.me.uid}`, 60, 86400e3); await spend(c, `ask_${org}`, 600, 86400e3);
  // Facts come from the server's own copy of this one estate. The caller supplies only the question.
  const w = need(await loadEstate(c.ports.db, org, id)), mem = (await c.ports.db.get<Memory>(memoryPath(org, id, c.me.uid)))?.turns ?? [], now = c.ports.now();
  let { actions: _, ...a } = withClock(zonedNow(w.org.timeZone, now), () => answer(w.state, id, question, mem));
  if (w.org.externalAi && w.org.aiApproval && c.ports.model && a.confidence !== 'insufficient' && !a.draft) {
    const facts = [a.text, ...a.bullets].map((x) => x.slice(0, 900)).slice(0, 16), sources = a.refs.slice(0, 8).map((r) => ({ id: r.id, label: r.label.slice(0, 200), quote: (r.quote ?? '').slice(0, 1200) })), t0 = Date.now(), step = (status: 'completed' | 'failed', result: string) => [...a.trace, { agent: 'orchestrator' as const, name: 'Model provider', status, ms: Date.now() - t0, refs: [id], result }];
    try {
      const r = parse(z.strictObject({ text: z.string().min(1).max(2400), citedIds: z.array(z.string()).max(8), insufficientEvidence: z.boolean() }), await Promise.race([c.ports.model.ask(question, facts, sources), new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), 20_000).unref())]));
      if (r.citedIds.some((x) => !sources.some((s) => s.id === x)) || unsupportedFigures(r.text, facts).length) throw new Error('unsupported'); a = { ...a, mode: 'Live AI', text: r.text, trace: step('completed', 'Reply checked against records') };
    } catch { a = { ...a, trace: step('failed', 'The provider reply was not used. Local Rules answered.') }; }
  }
  // Access can end while a reply is prepared, so it is checked again before anything is returned or remembered.
  await c.ports.db.tx(async (t) => { const m = await authorize(t, c.me, org, 'assistant.ask', id); t.set(memoryPath(org, id, c.me.uid), { turns: [...mem, { question, intent: a.intent, beneficiaryId: a.beneficiaryId, amountCents: a.amountCents }].slice(-6), at: now.toISOString() }); writeAudit(t, { ...base(c, org, m.name), estateId: id, action: 'Assistant question answered', recordType: 'assistant', detail: a.mode }, now); });
  return a;
}
export async function forget(c: Call, org: string, id: string) { await authorize(c.ports.db, c.me, org, 'assistant.ask', id); await c.ports.db.tx(async (t) => t.del(memoryPath(org, id, c.me.uid))); return { ok: true }; }
export { denied };
