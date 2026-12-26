import { createHash } from 'node:crypto';
import { z } from 'zod';
import { ASSET_CATEGORIES, FILING_STAGES, STAGES, type Asset, type Beneficiary, type Doc, type Obligation, type ScenarioAdjustments } from '@/domain/types';
import { approvalSnapshot, approveReview, endReview, requestReview, reviewRefusal, snapshotDigest, type Person } from '@/domain/approval';
import { approvalBlockers, estateSlice, simulate, totalsFor, type Blocker } from '@/domain/finance';
import { usd } from '@/domain/util';
import { checkMessage } from '@/ai/agents';
import { extractFields, splitSections } from '@/ai/extract';
import type { PrivateAction } from './authz';
import type { PDoc, PMessage, Work } from './estate';
import { conflict, invalid, notFound } from './errors';
import { newId } from './ids';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'Invalid record reference.');
const text = (label: string, max = 200) => z.string().trim().min(1, `Enter ${label}.`).max(max, `Shorten ${label} to ${max} characters.`);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.').refine((v) => { const d = new Date(`${v}T00:00:00Z`); return !Number.isNaN(+d) && d.toISOString().startsWith(v); }, 'Enter a valid date.');
const cents = z.number().int('Enter a valid amount.').min(0, 'Amounts cannot be negative.').max(1_000_000_000_000, 'That amount is too large.');
const ids = z.array(id).max(50), note = z.string().max(2000).default('');
const account = z.string().max(40).refine((v) => !/\d{5,}/.test(v.replace(/[\s-]/g, '')), 'Enter only the last four digits of an account.').default('');
export const estateFields = { decedent: text("the decedent's name"), dateOfDeath: day, jurisdiction: text('a jurisdiction'), court: z.string().trim().max(200).default(''), executor: text('an executor'), notes: z.string().max(4000).default('') };
const adjustments = z.strictObject({ assetValues: z.record(id, cents), saleCostsCents: cents, extraClaimsCents: cents, extraExpensesCents: cents, reserveDeltaCents: z.number().int().min(-1_000_000_000_000).max(1_000_000_000_000), shares: z.record(id, z.number().int().min(0).max(10000)) });

interface Ctx { w: Work; who: Person; now: string; e: ReturnType<typeof estateSlice> }
interface Log { action: string; recordType: string; recordId: string; detail: string }
interface Command<S extends z.ZodType> { need: PrivateAction; input: S; closed?: boolean; run(c: Ctx, p: z.output<S>): Log }
const cmd = <S extends z.ZodType>(need: PrivateAction, input: S, run: Command<S>['run'], closed = false): Command<S> => ({ need, input, run, closed });
const find = <T extends { id: string }>(l: T[], x: string, what: string): T => { const r = l.find((y) => y.id === x); if (!r) throw notFound(`${what} was not found.`); return r; };
const put = <T extends { id: string }>(l: T[], x: T) => { const i = l.findIndex((y) => y.id === x.id); if (i < 0) { if (l.length >= 400) throw invalid('This estate has reached the limit of 400 records of this type.'); l.push(x); } else l[i] = x; };
const drop = <T extends { id: string }>(l: T[], x: string) => { const i = l.findIndex((y) => y.id === x); if (i >= 0) l.splice(i, 1); };
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
/** Evidence links must point at documents in this estate. */
const known = (c: Ctx, list: string[]) => { for (const x of list) find(c.e.documents, x, 'The linked document'); return [...new Set(list)]; };

/** The shared blockers, plus the private rule that a person has accepted each document an included record relies on. */
export function privateBlockers(w: Work): Blocker[] {
  const e = estateSlice(w.state, w.estate.id), out = approvalBlockers(w.state, w.estate.id);
  if (w.org.policy.requireEvidence) for (const d of e.documents) if (d.status === 'received' && (e.assets.some((a) => a.inclusion === 'included' && a.evidenceIds.includes(d.id)) || e.obligations.some((o) => o.evidenceIds.includes(d.id)))) out.push({ code: 'review', message: `"${d.title}" has not been reviewed by an attorney.`, link: '' });
  return out;
}
const messageDigest = (m: Pick<PMessage, 'subject' | 'body' | 'beneficiaryId'>, b: Beneficiary) => sha(JSON.stringify([m.subject, m.body, m.beneficiaryId, b.name, b.email]));
const disclosure = (c: Ctx, m: PMessage) => {
  const b = find(c.e.beneficiaries, m.beneficiaryId, 'The recipient'); if (!b.verified) throw conflict('recipient', `${b.name}'s identity is not verified.`);
  const bad = checkMessage(c.w.state, c.w.estate.id, m.beneficiaryId, `${m.subject}\n${m.body}`).filter((i) => i.blocking); if (bad.length) throw conflict('disclosure', bad[0].message);
  return b;
};
export function putDocumentVersion(c: Pick<Ctx, 'who' | 'now' | 'w'>, old: PDoc | undefined, next: Partial<PDoc> & { title: string; category: string; hash: string; status: Doc['status'] }): PDoc {
  const { hash, ...n } = next, version = old && (old.history?.length ?? 0) > 0 ? old.version + 1 : 1;
  const d: PDoc = { id: old?.id ?? newId(), estateId: c.w.estate.id, version, date: c.now.slice(0, 10), source: 'Workspace', required: old?.required ?? false, sections: [], fields: [], valuations: [], synthetic: false, contentHash: hash, ...n, reviewedById: undefined, history: [...(old?.history ?? []), { version, at: c.now, by: c.who.name, sha: hash, status: n.status }] };
  put(c.w.state.documents as PDoc[], d); return d;
}

export const COMMANDS = {
  'estate.update': cmd('estate.edit', z.strictObject(estateFields), ({ w, now }, p) => { Object.assign(w.estate, p, { name: `Estate of ${p.decedent}`, updatedAt: now }); return { action: 'Estate updated', recordType: 'estate', recordId: w.estate.id, detail: w.estate.name }; }),
  'estate.counselNotes': cmd('estate.close', z.strictObject({ counselNotes: z.string().max(4000) }), ({ w, now }, p) => { w.estate.counselNotes = p.counselNotes; w.estate.updatedAt = now; return { action: 'Counsel notes updated', recordType: 'estate', recordId: w.estate.id, detail: '' }; }),
  'estate.stage': cmd('estate.edit', z.strictObject({ stage: z.enum(STAGES).exclude(['Completed']) }), ({ w, now }, p) => { const from = w.estate.stage; w.estate.stage = p.stage; w.estate.updatedAt = now; return { action: 'Estate stage changed', recordType: 'estate', recordId: w.estate.id, detail: `${from} to ${p.stage}` }; }),
  'estate.close': cmd('estate.close', z.strictObject({}), ({ w, now, e }) => { const open = e.tasks.filter((t) => t.status !== 'done').length; if (open) throw conflict('open_tasks', `Complete or remove ${open} open task${open === 1 ? '' : 's'} first.`); Object.assign(w.estate, { stage: 'Completed', closedAt: now, updatedAt: now }); return { action: 'Estate closed', recordType: 'estate', recordId: w.estate.id, detail: '' }; }),
  'estate.reopen': cmd('estate.close', z.strictObject({ reason: text('a reason', 500) }), ({ w, now }, p) => { if (w.estate.stage !== 'Completed') throw conflict('not_closed', 'This estate is already open.'); Object.assign(w.estate, { stage: 'Distribution review', closedAt: null, updatedAt: now }); return { action: 'Estate reopened', recordType: 'estate', recordId: w.estate.id, detail: p.reason }; }, true),

  'asset.save': cmd('finance.edit', z.strictObject({ id: id.optional(), name: text('an asset name'), category: z.enum(ASSET_CATEGORIES), valueCents: cents, liquid: z.boolean(), inclusion: z.enum(['included', 'excluded', 'unresolved']), account, note, evidenceIds: ids.default([]) }), (c, p) => {
    const old = p.id ? find(c.e.assets, p.id, 'The asset') : undefined, next: Asset = { ...p, id: old?.id ?? newId(), estateId: c.w.estate.id, evidenceIds: known(c, p.evidenceIds), verified: false };
    const same = old && (['name', 'category', 'valueCents', 'liquid', 'inclusion', 'account'] as const).every((k) => old[k] === next[k]) && old.evidenceIds.join() === next.evidenceIds.join();
    next.verified = !!same && old.verified; put(c.w.state.assets, next);
    return { action: old ? 'Asset updated' : 'Asset added', recordType: 'asset', recordId: next.id, detail: old && old.valueCents !== next.valueCents ? `${next.name}: ${usd(old.valueCents)} to ${usd(next.valueCents)}` : next.name };
  }),
  'asset.verify': cmd('evidence.verify', z.strictObject({ id, verified: z.boolean() }), (c, p) => { const a = find(c.e.assets, p.id, 'The asset'); if (p.verified && !a.evidenceIds.some((x) => c.e.documents.find((d) => d.id === x)?.status === 'reviewed')) throw conflict('evidence', 'Review a linked document before you verify this asset.'); a.verified = p.verified; return { action: p.verified ? 'Asset verified' : 'Asset verification withdrawn', recordType: 'asset', recordId: a.id, detail: a.name }; }),
  'asset.remove': cmd('finance.edit', z.strictObject({ id }), (c, p) => { const a = find(c.e.assets, p.id, 'The asset'); drop(c.w.state.assets, p.id); c.e.documents.forEach((d) => { d.valuations = d.valuations.filter((v) => v.assetId !== p.id); }); return { action: 'Asset removed', recordType: 'asset', recordId: a.id, detail: a.name }; }),
  'obligation.save': cmd('finance.edit', z.strictObject({ id: id.optional(), name: text('a name'), kind: z.enum(['liability', 'expense', 'reserve']), category: z.string().trim().max(100).default('Other'), amountCents: cents, status: z.enum(['confirmed', 'pending', 'disputed', 'settled']), creditor: z.string().trim().max(200).default(''), note, evidenceIds: ids.default([]) }), (c, p) => {
    const old = p.id ? find(c.e.obligations, p.id, 'The obligation') : undefined, next: Obligation = { ...p, id: old?.id ?? newId(), estateId: c.w.estate.id, evidenceIds: known(c, p.evidenceIds), verified: false };
    next.verified = !!old && old.verified && (['name', 'kind', 'amountCents', 'status', 'creditor'] as const).every((k) => old[k] === next[k]) && old.evidenceIds.join() === next.evidenceIds.join(); put(c.w.state.obligations, next);
    return { action: old ? 'Obligation updated' : 'Obligation added', recordType: 'obligation', recordId: next.id, detail: next.name };
  }),
  'obligation.verify': cmd('evidence.verify', z.strictObject({ id, verified: z.boolean() }), (c, p) => { const o = find(c.e.obligations, p.id, 'The obligation'); o.verified = p.verified; return { action: p.verified ? 'Obligation verified' : 'Obligation verification withdrawn', recordType: 'obligation', recordId: o.id, detail: o.name }; }),
  'obligation.remove': cmd('finance.edit', z.strictObject({ id }), (c, p) => { const o = find(c.e.obligations, p.id, 'The obligation'); drop(c.w.state.obligations, p.id); return { action: 'Obligation removed', recordType: 'obligation', recordId: o.id, detail: o.name }; }),
  'beneficiary.save': cmd('beneficiary.edit', z.strictObject({ id: id.optional(), name: text("the beneficiary's name"), relationship: text('a relationship'), shareBps: z.number().int().min(0, 'Shares cannot be negative.').max(10000, 'A share cannot exceed 100%.'), email: z.union([z.literal(''), z.email('Enter a valid email address.').max(200)]), preference: z.enum(['Email', 'Post', 'Telephone', 'Portal']).default('Email'), instruction: z.string().max(2000).default(''), instructionDocId: z.union([z.literal(''), id]).default('') }), (c, p) => {
    if (p.instructionDocId) known(c, [p.instructionDocId]);
    const old = p.id ? find(c.e.beneficiaries, p.id, 'The beneficiary') : undefined, next: Beneficiary = { ...p, id: old?.id ?? newId(), estateId: c.w.estate.id, verified: !!old && old.verified && old.name === p.name && old.email === p.email };
    put(c.w.state.beneficiaries, next); return { action: old ? 'Beneficiary updated' : 'Beneficiary added', recordType: 'beneficiary', recordId: next.id, detail: next.name };
  }),
  'beneficiary.verify': cmd('evidence.verify', z.strictObject({ id, verified: z.boolean() }), (c, p) => { const b = find(c.e.beneficiaries, p.id, 'The beneficiary'); b.verified = p.verified; return { action: p.verified ? 'Beneficiary identity verified' : 'Beneficiary verification withdrawn', recordType: 'beneficiary', recordId: b.id, detail: b.name }; }),
  'beneficiary.remove': cmd('beneficiary.edit', z.strictObject({ id }), (c, p) => { const b = find(c.e.beneficiaries, p.id, 'The beneficiary'); drop(c.w.state.beneficiaries, p.id); c.w.messages = c.w.messages.filter((m) => m.beneficiaryId !== p.id || m.status === 'released'); c.w.releases.forEach((r) => { if (r.beneficiaryId === p.id) r.status = 'withdrawn'; }); return { action: 'Beneficiary removed', recordType: 'beneficiary', recordId: b.id, detail: b.name }; }),

  'document.request': cmd('document.add', z.strictObject({ title: text('a document title'), category: text('a category', 60), required: z.boolean().default(true) }), (c, p) => { const d: PDoc = { id: newId(), estateId: c.w.estate.id, version: 1, date: c.now.slice(0, 10), source: 'Requested', status: 'missing', sections: [], fields: [], valuations: [], synthetic: false, history: [], ...p }; put(c.w.state.documents, d); return { action: 'Document requested', recordType: 'document', recordId: d.id, detail: d.title }; }),
  'document.text': cmd('document.add', z.strictObject({ id: id.optional(), title: text('a document title'), category: text('a category', 60), text: z.string().trim().min(20, 'Add at least one sentence of text.').max(120_000, 'Shorten the text to 120,000 characters.') }), (c, p) => {
    const old = p.id ? find(c.e.documents as PDoc[], p.id, 'The document') : undefined, sections = splitSections(p.text), d = putDocumentVersion(c, old, { title: p.title, category: p.category, hash: sha(p.text), status: 'received', source: 'Text entered by a person', sections, fields: extractFields(sections), valuations: [] });
    return { action: old ? 'Document replaced' : 'Document added', recordType: 'document', recordId: d.id, detail: `${d.title}, version ${d.version}` };
  }),
  'document.review': cmd('document.review', z.strictObject({ id }), (c, p) => { const d = find(c.e.documents as PDoc[], p.id, 'The document'); if (d.status === 'missing') throw conflict('missing', d.file?.state === 'quarantined' ? 'The file is still in quarantine.' : 'This document has not been received.'); d.status = 'reviewed'; d.reviewedById = c.who.id; return { action: 'Document reviewed', recordType: 'document', recordId: d.id, detail: `${d.title}, version ${d.version}` }; }),
  'document.withdraw': cmd('document.review', z.strictObject({ id, reason: text('a reason', 500) }), (c, p) => { const d = find(c.e.documents as PDoc[], p.id, 'The document'); d.status = 'missing'; d.reviewedById = undefined; return { action: 'Document withdrawn', recordType: 'document', recordId: d.id, detail: `${d.title}. ${p.reason}` }; }),
  'document.value': cmd('document.review', z.strictObject({ id, assetId: id, valueCents: cents }), (c, p) => { const d = find(c.e.documents, p.id, 'The document'), a = find(c.e.assets, p.assetId, 'The asset'); d.valuations = [...d.valuations.filter((v) => v.assetId !== a.id), { assetId: a.id, cents: p.valueCents, section: 0 }]; if (!a.evidenceIds.includes(d.id)) { a.evidenceIds = [...a.evidenceIds, d.id]; a.verified = false; } return { action: 'Valuation recorded from document', recordType: 'document', recordId: d.id, detail: `${a.name}: ${usd(p.valueCents)}` }; }),
  'document.remove': cmd('document.review', z.strictObject({ id }), (c, p) => { const d = find(c.e.documents, p.id, 'The document'); drop(c.w.state.documents, p.id); c.e.assets.forEach((a) => { if (a.evidenceIds.includes(p.id)) { a.evidenceIds = a.evidenceIds.filter((x) => x !== p.id); a.verified = false; } }); c.e.obligations.forEach((o) => { if (o.evidenceIds.includes(p.id)) { o.evidenceIds = o.evidenceIds.filter((x) => x !== p.id); o.verified = false; } }); c.e.beneficiaries.forEach((b) => { if (b.instructionDocId === p.id) b.instructionDocId = ''; }); return { action: 'Document removed', recordType: 'document', recordId: d.id, detail: d.title }; }),

  'task.save': cmd('task.edit', z.strictObject({ id: id.optional(), title: text('a task title'), owner: text('an owner'), due: day, priority: z.enum(['low', 'medium', 'high', 'critical']), dependsOn: ids.default([]), note }), (c, p) => {
    const old = p.id ? find(c.e.tasks, p.id, 'The task') : undefined, key = old?.id ?? newId(); p.dependsOn.forEach((x) => find(c.e.tasks, x, 'The prerequisite'));
    const reaches = (x: string, seen = new Set<string>()): boolean => x === key || (!seen.has(x) && !!seen.add(x) && (c.e.tasks.find((t) => t.id === x)?.dependsOn ?? []).some((y) => reaches(y, seen))); if (p.dependsOn.some((x) => reaches(x))) throw invalid('A task cannot depend on itself.');
    put(c.w.state.tasks, { evidenceIds: [], status: 'open', ...old, ...p, id: key, estateId: c.w.estate.id }); return { action: old ? 'Task updated' : 'Task added', recordType: 'task', recordId: key, detail: p.title };
  }),
  'task.complete': cmd('task.edit', z.strictObject({ id, done: z.boolean() }), (c, p) => { const t = find(c.e.tasks, p.id, 'The task'); if (p.done && t.dependsOn.some((x) => c.e.tasks.some((y) => y.id === x && y.status !== 'done'))) throw conflict('blocked', 'Complete the prerequisites first.'); t.status = p.done ? 'done' : 'open'; t.completedAt = p.done ? c.now : undefined; return { action: p.done ? 'Task completed' : 'Task reopened', recordType: 'task', recordId: t.id, detail: t.title }; }),
  'task.remove': cmd('task.edit', z.strictObject({ id }), (c, p) => { const t = find(c.e.tasks, p.id, 'The task'); drop(c.w.state.tasks, p.id); c.e.tasks.forEach((x) => { x.dependsOn = x.dependsOn.filter((y) => y !== p.id); }); return { action: 'Task removed', recordType: 'task', recordId: t.id, detail: t.title }; }),
  'filing.save': cmd('task.edit', z.strictObject({ id: id.optional(), title: text('a filing title'), court: z.string().trim().max(200).default(''), due: day }), (c, p) => { const old = p.id ? find(c.e.filings, p.id, 'The filing') : undefined, key = old?.id ?? newId(); put(c.w.state.filings, { stage: 0, reference: '', ackReference: '', history: [], ...old, ...p, id: key, estateId: c.w.estate.id }); return { action: old ? 'Filing updated' : 'Filing added', recordType: 'filing', recordId: key, detail: p.title }; }),
  'filing.advance': cmd('task.edit', z.strictObject({ id, reference: z.string().trim().max(100).default('') }), (c, p) => { const f = find(c.e.filings, p.id, 'The filing'); if (f.stage >= FILING_STAGES.length - 1) throw conflict('final', 'This filing is already complete.'); if (f.stage >= 2 && !p.reference) throw invalid('Enter the reference from the court. EverTrust does not file anything.'); f.stage += 1; if (f.stage === 3) f.reference = p.reference; if (f.stage === 4) f.ackReference = p.reference; f.history = [...f.history, { at: c.now, note: `${FILING_STAGES[f.stage]}${p.reference ? ` (${p.reference})` : ''}` }]; return { action: 'Filing record advanced', recordType: 'filing', recordId: f.id, detail: `${f.title}: ${FILING_STAGES[f.stage]}` }; }),

  'scenario.save': cmd('scenario.run', z.strictObject({ name: text('a scenario name', 100), adjustments }), (c, p) => { const s = scenario(c, p.adjustments), key = newId(); put(c.w.state.scenarios, { id: key, estateId: c.w.estate.id, name: p.name, adjustments: p.adjustments, createdAt: c.now, baselineDistributable: totalsFor(c.w.state, c.w.estate.id).distributableCents, simulatedDistributable: s.totals.distributableCents, baselineDigest: snapshotDigest(approvalSnapshot(c.w.state, c.w.estate.id)) }); return { action: 'Scenario saved', recordType: 'scenario', recordId: key, detail: p.name }; }),
  'scenario.remove': cmd('scenario.run', z.strictObject({ id }), (c, p) => { find(c.w.state.scenarios, p.id, 'The scenario'); drop(c.w.state.scenarios, p.id); return { action: 'Scenario removed', recordType: 'scenario', recordId: p.id, detail: '' }; }),
  'scenario.apply': cmd('finance.edit', z.strictObject({ id, acceptStale: z.boolean().default(false) }), (c, p) => {
    const x = find(c.w.state.scenarios, p.id, 'The scenario'), before = totalsFor(c.w.state, c.w.estate.id).distributableCents;
    if (x.baselineDigest !== snapshotDigest(approvalSnapshot(c.w.state, c.w.estate.id)) && !p.acceptStale) throw conflict('stale_scenario', 'Records changed since this scenario was saved. Compare it again before you apply it.');
    const s = scenario(c, x.adjustments), old = new Map(c.e.assets.map((a) => [a.id, a.valueCents])); s.assets.forEach((a) => { if (old.get(a.id) !== a.valueCents) a.verified = false; });
    c.w.state.assets = s.assets; c.w.state.beneficiaries = s.beneficiaries; c.w.state.obligations = s.obligations.map((o) => (o.id.startsWith('sim-') ? { ...o, id: newId(), estateId: c.w.estate.id } : o));
    return { action: 'Scenario applied', recordType: 'scenario', recordId: x.id, detail: `${usd(before)} to ${usd(s.totals.distributableCents)}` };
  }),

  'message.save': cmd('message.draft', z.strictObject({ id: id.optional(), beneficiaryId: id, subject: text('a subject'), body: z.string().trim().min(1, 'Enter a message.').max(8000, 'Shorten the message.'), tone: z.enum(['Warm', 'Formal', 'Concise']).default('Warm') }), (c, p) => {
    const b = find(c.e.beneficiaries, p.beneficiaryId, 'The recipient'), old = p.id ? find(c.w.messages, p.id, 'The message') : undefined; if (old?.status === 'released') throw conflict('released', 'A released message cannot be edited. Start a new one.');
    const m: PMessage = { ...p, id: old?.id ?? newId(), estateId: c.w.estate.id, to: b.name, status: 'draft', createdAt: old?.createdAt ?? c.now, updatedAt: c.now, authorId: c.who.id }; put(c.w.messages, m); return { action: old ? 'Message draft updated' : 'Message drafted', recordType: 'message', recordId: m.id, detail: '' };
  }),
  'message.submit': cmd('message.draft', z.strictObject({ id }), (c, p) => { const m = find(c.w.messages, p.id, 'The message'); if (m.status !== 'draft') throw conflict('status', 'Only a draft can be submitted.'); Object.assign(m, { status: 'in review', submittedById: c.who.id, updatedAt: c.now }); return { action: 'Message submitted for review', recordType: 'message', recordId: m.id, detail: '' }; }),
  'message.return': cmd('message.draft', z.strictObject({ id }), (c, p) => { const m = find(c.w.messages, p.id, 'The message'); if (m.status !== 'in review' && m.status !== 'approved') throw conflict('status', 'This message is not in review.'); Object.assign(m, { status: 'draft', approvedBy: undefined, approvedById: undefined, approvedDigest: undefined, updatedAt: c.now }); return { action: 'Message returned to draft', recordType: 'message', recordId: m.id, detail: '' }; }),
  'message.approve': cmd('message.approve', z.strictObject({ id }), (c, p) => { const m = find(c.w.messages, p.id, 'The message'); if (m.status !== 'in review') throw conflict('status', 'This message is not in review.'); if (m.submittedById === c.who.id || m.authorId === c.who.id) throw conflict('second_person', 'A different person must approve this message.'); const b = disclosure(c, m); Object.assign(m, { status: 'approved', approvedBy: c.who.name, approvedById: c.who.id, approvedDigest: messageDigest(m, b), updatedAt: c.now }); return { action: 'Message approved', recordType: 'message', recordId: m.id, detail: '' }; }),
  'message.release': cmd('release.publish', z.strictObject({ id }), (c, p) => { const m = find(c.w.messages, p.id, 'The message'); if (m.status !== 'approved') throw conflict('status', 'Approve this message first.'); const b = disclosure(c, m); if (messageDigest(m, b) !== m.approvedDigest) throw conflict('changed', 'The recipient changed after approval. Return this message to draft and review it again.'); m.status = 'released'; m.updatedAt = c.now; c.w.releases.push({ id: newId(), estateId: c.w.estate.id, beneficiaryId: b.id, kind: 'message', title: m.subject, body: m.body, at: c.now, by: c.who.name, status: 'current' }); return { action: 'Message released to beneficiary portal', recordType: 'message', recordId: m.id, detail: '' }; }),
  'message.remove': cmd('message.draft', z.strictObject({ id }), (c, p) => { const m = find(c.w.messages, p.id, 'The message'); if (m.status === 'released') throw conflict('released', 'A released message cannot be deleted.'); drop(c.w.messages, p.id); return { action: 'Message draft deleted', recordType: 'message', recordId: m.id, detail: '' }; }),

  'distribution.request': cmd('distribution.request', z.strictObject({ note: z.string().max(1000).default('') }), (c, p) => { const b = privateBlockers(c.w); if (b.length) throw conflict('blocked', `Review cannot be requested. ${b[0].message}`); const a = c.w.state.approvals[0]; if (a && a.status !== 'Draft') throw conflict('status', 'A review is already open for these figures.'); const r = requestReview(c.w.state, c.w.estate.id, c.who, p.note, c.now); return { action: 'Distribution review requested', recordType: 'approval', recordId: r.fingerprint, detail: usd(r.distributableCents) }; }),
  'distribution.approve': cmd('distribution.approve', z.strictObject({ note: z.string().max(1000).default(''), fingerprint: z.string().max(80) }), (c, p) => {
    const a = c.w.state.approvals[0], no = reviewRefusal(c.w.state, a, c.who), b = privateBlockers(c.w); if (no) throw conflict('refused', no); if (a.fingerprint !== p.fingerprint) throw conflict('stale', 'The request changed while you were reading it. Review the current figures.'); if (b.length) throw conflict('blocked', `Approval blocked. ${b[0].message}`);
    approveReview(a, c.who, p.note, c.now); return { action: 'Distribution approved', recordType: 'approval', recordId: a.fingerprint, detail: `${usd(a.distributableCents)}. No payment made.` };
  }),
  'distribution.return': cmd('distribution.return', z.strictObject({ reason: text('a reason', 500) }), (c, p) => { const a = c.w.state.approvals[0]; if (!a || a.status === 'Draft') throw conflict('status', 'There is no open review.'); endReview(a, 'returned', c.who, p.reason, c.now, a.distributableCents); return { action: 'Distribution returned to draft', recordType: 'approval', recordId: a.fingerprint, detail: p.reason }; }),
  'statement.release': cmd('release.publish', z.strictObject({ beneficiaryId: id }), (c, p) => {
    const a = c.w.state.approvals[0], b = find(c.e.beneficiaries, p.beneficiaryId, 'The beneficiary'); if (a?.status !== 'Approved simulation') throw conflict('not_approved', 'Approve the distribution first.'); if (!b.verified) throw conflict('recipient', `${b.name}'s identity is not verified.`);
    const mine = totalsFor(c.w.state, c.w.estate.id).allocations.find((x) => x.beneficiaryId === b.id)!; c.w.releases.forEach((r) => { if (r.kind === 'statement' && r.beneficiaryId === b.id) r.status = 'withdrawn'; });
    c.w.releases.push({ id: newId(), estateId: c.w.estate.id, beneficiaryId: b.id, kind: 'statement', title: 'Projected distribution statement', body: 'This projection was reviewed by two people. It is not a payment, and it can change if the estate records change. It is not legal advice.', at: c.now, by: c.who.name, status: 'current', cents: mine.cents, shareBps: mine.shareBps, approvalFingerprint: a.fingerprint });
    return { action: 'Statement released to beneficiary portal', recordType: 'beneficiary', recordId: b.id, detail: '' };
  }),
};
function scenario(c: Ctx, a: ScenarioAdjustments) {
  Object.keys(a.assetValues).forEach((x) => find(c.e.assets, x, 'A scenario asset')); Object.keys(a.shares).forEach((x) => find(c.e.beneficiaries, x, 'A scenario beneficiary'));
  return simulate(c.e, a, c.w.estate.id);
}
export type CommandType = keyof typeof COMMANDS;
export const isCommand = (t: string): t is CommandType => Object.hasOwn(COMMANDS, t);
export function runCommand(type: CommandType, w: Work, payload: unknown, who: Person, now: string): Log {
  const c = COMMANDS[type] as unknown as Command<z.ZodType>, p = c.input.safeParse(payload);
  if (!p.success) throw invalid(p.error.issues[0].code === 'unrecognized_keys' ? 'The request contains fields that are not accepted.' : p.error.issues[0].message);
  if (w.estate.stage === 'Completed' && !c.closed) throw conflict('closed', 'This estate is closed. Reopen it to make changes.');
  return c.run({ w, who, now, e: estateSlice(w.state, w.estate.id) }, p.data);
}
