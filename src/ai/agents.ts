import type { AgentId, AppState, Finding, Ref, Severity, TraceStep } from '@/domain/types';
import { approvalBlockers, computeTotals, estateSlice, findDuplicates, liquidityWarnings, type Slice, type Totals } from '@/domain/finance';
import { valuationConflicts } from '@/domain/readiness';
import { daysUntil, dueLabel, pct, usd } from '@/domain/util';
import { extractFields, suspiciousPassages } from './extract';
import { refLink } from './retrieval';

export type AgentFinding = Omit<Finding, 'id' | 'runId' | 'at' | 'status'>;
export interface AgentContext { state: AppState; estateId: string; slice: Slice; totals: Totals }
export interface AgentOutput { findings: AgentFinding[]; refs: string[]; result: string }
export interface Specialist { id: Exclude<AgentId, 'orchestrator'>; name: string; purpose: string; inputs: string; run(ctx: AgentContext): AgentOutput }

const make = (ctx: AgentContext, agent: AgentId, key: string, severity: Severity, title: string, detail: string, refs: Ref[], recommendation: string, link?: string): AgentFinding =>
  ({ estateId: ctx.estateId, agent, key, severity, title, detail, refs, recommendation, link: link ?? (refs[0] ? refLink(refs[0], ctx.estateId) : `/cases/${ctx.estateId}`) });

const intake: Specialist = {
  id: 'intake', name: 'Intake Agent', purpose: 'Extracts names, dates, amounts and categories. Suggests records for a person to confirm.', inputs: 'Document passages',
  run(ctx) {
    const docs = ctx.slice.documents.filter((d) => d.status === 'received'), findings: AgentFinding[] = [];
    let fields = 0;
    for (const d of docs) {
      const n = d.fields.length ? d.fields.filter((f) => f.status === 'pending').length : extractFields(d.sections).length;
      fields += n;
      findings.push(make(ctx, 'intake', `intake:${d.id}`, 'info', `"${d.title}" awaits review`, `${n} fields can be confirmed from this document.`, [{ type: 'document', id: d.id, label: d.title }], 'Review the extracted fields, then mark the document reviewed.'));
    }
    return { findings, refs: docs.map((d) => d.id), result: `${docs.length} unreviewed documents, ${fields} candidate fields` };
  },
};
const evidence: Specialist = {
  id: 'evidence', name: 'Evidence Agent', purpose: 'Matches documents to records. Finds missing evidence, conflicting valuations and duplicates.', inputs: 'Assets, obligations, documents',
  run(ctx) {
    const { assets, documents, obligations } = ctx.slice, out: AgentFinding[] = [], file = new Set(documents.filter((d) => d.status !== 'missing').map((d) => d.id));
    for (const a of assets.filter((x) => x.inclusion === 'included' && !x.evidenceIds.some((id) => file.has(id)))) {
      const want = documents.filter((d) => a.evidenceIds.includes(d.id));
      out.push(make(ctx, 'evidence', `noevidence:${a.id}`, 'critical', `Missing evidence for ${a.name}`, `${usd(a.valueCents)} is included in the estate total with no document on file.${want.length ? ` Expected: ${want.map((d) => d.title).join(', ')}.` : ''}`, [{ type: 'asset', id: a.id, label: a.name }, ...want.map((d) => ({ type: 'document' as const, id: d.id, label: `${d.title} (missing)` }))], 'Request the document, then link it to the asset.'));
    }
    for (const d of documents.filter((x) => x.required && x.status === 'missing' && !assets.some((a) => a.evidenceIds.includes(x.id))))
      out.push(make(ctx, 'evidence', `missingdoc:${d.id}`, 'warning', `${d.title} has not been received`, `Source: ${d.source}.`, [{ type: 'document', id: d.id, label: d.title }], 'Request the document and record the date.'));
    for (const c of valuationConflicts(ctx.state, ctx.estateId))
      out.push(make(ctx, 'evidence', `conflict:${c.asset.id}:${c.values.map((v) => v.cents).sort((a, b) => a - b).join('-')}`, 'warning', `Conflicting valuations for ${c.asset.name}`, `${c.values.map((v) => `${v.title}: ${usd(v.cents)}`).join('; ')}. The difference is ${usd(c.spreadCents)}.`, [{ type: 'asset', id: c.asset.id, label: c.asset.name }, ...c.values.map((v) => ({ type: 'document' as const, id: v.docId, label: v.title, section: v.section }))], 'Compare both sources and record which valuation the estate relies on.'));
    for (const [a, b] of findDuplicates(assets)) out.push(make(ctx, 'evidence', `dup:${a.id}:${b.id}`, 'critical', `Possible duplicate: ${a.name}`, `"${a.name}" and "${b.name}" share an account reference or value.`, [{ type: 'asset', id: a.id, label: a.name }, { type: 'asset', id: b.id, label: b.name }], 'Exclude or delete one record.'));
    return { findings: out, refs: [...assets.map((a) => a.id), ...documents.map((d) => d.id)], result: `${assets.length} assets and ${obligations.length} obligations matched against ${file.size} documents` };
  },
};
const timeline: Specialist = {
  id: 'timeline', name: 'Timeline Agent', purpose: 'Reviews recorded deadlines, prerequisites and incomplete tasks.', inputs: 'Tasks, filings, reminder threshold',
  run(ctx) {
    const { tasks, filings } = ctx.slice, limit = ctx.state.settings.reminderDays, out: AgentFinding[] = [];
    for (const t of tasks.filter((x) => x.status !== 'done')) {
      const n = daysUntil(t.due), ref: Ref[] = [{ type: 'task', id: t.id, label: t.title }];
      if (n < 0) out.push(make(ctx, 'timeline', `overdue:${t.id}`, 'critical', `Overdue: ${t.title}`, `${dueLabel(t.due)}. Owner: ${t.owner}.`, ref, 'Complete the task or record a new date with a reason.'));
      else if (n <= limit) out.push(make(ctx, 'timeline', `due:${t.id}`, 'warning', `${t.title}`, `${dueLabel(t.due)}. Owner: ${t.owner}.`, ref, 'Confirm the owner can meet this date.'));
      if (t.status === 'blocked') out.push(make(ctx, 'timeline', `blocked:${t.id}`, 'info', `Blocked: ${t.title}`, `Waiting for: ${t.dependsOn.map((id) => tasks.find((x) => x.id === id)).filter((x) => x && x.status !== 'done').map((x) => x!.title).join(', ')}.`, ref, 'Complete the prerequisites first.'));
    }
    for (const f of filings.filter((x) => x.stage < 3 && daysUntil(x.due) <= limit)) out.push(make(ctx, 'timeline', `filing:${f.id}`, daysUntil(f.due) < 0 ? 'critical' : 'warning', `Filing milestone: ${f.title}`, `${dueLabel(f.due)}. This date was entered by a person. Confirm it with counsel.`, [{ type: 'filing', id: f.id, label: f.title }], 'Move the filing through internal review.'));
    return { findings: out, refs: [...tasks.map((t) => t.id), ...filings.map((f) => f.id)], result: `${tasks.length} tasks and ${filings.length} filings checked with a ${limit}-day window` };
  },
};
const financial: Specialist = {
  id: 'financial', name: 'Financial Agent', purpose: 'Calls the deterministic engine. Finds deficits, invalid percentages and liquidity issues.', inputs: 'Assets, obligations, beneficiary shares',
  run(ctx) {
    const t = ctx.totals, est: Ref = { type: 'estate', id: ctx.estateId, label: ctx.slice.estate?.name ?? '' }, out: AgentFinding[] = [];
    if (t.insolvent) out.push(make(ctx, 'financial', 'insolvent', 'critical', 'Projected deficit', `Obligations exceed included assets by ${usd(-t.netCents)}.`, [est], 'Stop distribution planning and ask counsel to review.', `/assets?estate=${ctx.estateId}`));
    if (ctx.slice.beneficiaries.length && !t.sharesValid) out.push(make(ctx, 'financial', `shares:${t.shareTotalBps}`, 'critical', 'Beneficiary percentages are invalid', `Recorded shares total ${pct(t.shareTotalBps)}. They must total 100%.`, ctx.slice.beneficiaries.map((b) => ({ type: 'beneficiary', id: b.id, label: `${b.name}: ${pct(b.shareBps)}` })), 'Correct the shares against the supporting instruction.'));
    for (const o of ctx.slice.obligations.filter((x) => x.kind === 'liability' && !x.verified && x.status !== 'settled')) out.push(make(ctx, 'financial', `unverified:${o.id}`, 'warning', `Outstanding obligation not verified: ${o.name}`, `${usd(o.amountCents)} is ${o.status}. The full amount is deducted from the projection.`, [{ type: 'obligation', id: o.id, label: o.name }, ...o.evidenceIds.map((id) => ({ type: 'document' as const, id, label: ctx.slice.documents.find((d) => d.id === id)?.title ?? id }))], 'Request supporting invoices, then confirm or dispute the amount.'));
    if (!t.insolvent && t.liquidAfterObligationsCents < t.distributableCents) out.push(make(ctx, 'financial', 'liquidity', t.liquidAfterObligationsCents < 0 ? 'warning' : 'info', 'Liquid funds do not cover the projection', liquidityWarnings(t).find((w) => w.startsWith('Liquid')) ?? '', [est], 'Plan a sale or an in-kind transfer with the executor.', `/distributions?estate=${ctx.estateId}`));
    return { findings: out, refs: [...ctx.slice.assets.map((a) => a.id), ...ctx.slice.obligations.map((o) => o.id)], result: `Distributable ${usd(t.distributableCents)}; allocations ${t.sharesValid ? 'reconcile' : 'do not reconcile'}` };
  },
};
const communication: Specialist = {
  id: 'communication', name: 'Communication Agent', purpose: 'Drafts recipient-specific messages from approved facts.', inputs: 'Beneficiary record, approved facts, tone',
  run(ctx) {
    const pending = ctx.slice.messages.filter((m) => m.status === 'in review'), contacted = new Set(ctx.slice.messages.filter((m) => m.status === 'simulated outbox').map((m) => m.beneficiaryId));
    const out = pending.map((m) => make(ctx, 'communication', `msg:${m.id}`, 'info', `Message to ${m.to} awaits review`, m.subject, [{ type: 'message', id: m.id, label: m.subject }], 'Read the message, then approve or edit it.'));
    const silent = ctx.slice.beneficiaries.filter((b) => !contacted.has(b.id));
    if (silent.length) out.push(make(ctx, 'communication', `silent:${silent.map((b) => b.id).join()}`, 'info', 'Some beneficiaries have no approved update', `No approved message is recorded for ${silent.map((b) => b.name).join(', ')}.`, silent.map((b) => ({ type: 'beneficiary', id: b.id, label: b.name })), 'Draft an update for each person.', `/communications?estate=${ctx.estateId}`));
    return { findings: out, refs: ctx.slice.messages.map((m) => m.id), result: `${pending.length} messages await review` };
  },
};
const governance: Specialist = {
  id: 'governance', name: 'Governance Agent', purpose: 'Checks assertions, sensitive data, citations and approval requirements.', inputs: 'Other findings, messages, documents, policies',
  run(ctx) {
    const out: AgentFinding[] = [], blockers = approvalBlockers(ctx.state, ctx.estateId);
    for (const d of ctx.slice.documents) for (const p of suspiciousPassages(d.sections)) out.push(make(ctx, 'governance', `inject:${d.id}:${p.index}`, 'warning', `Embedded instructions ignored in "${d.title}"`, 'A passage tries to direct the system. It was treated as untrusted evidence and had no effect.', [{ type: 'document', id: d.id, label: d.title, section: p.index }], 'Check where this document came from.'));
    for (const m of ctx.slice.messages.filter((x) => x.status !== 'simulated outbox')) for (const issue of checkMessage(ctx.state, ctx.estateId, m.beneficiaryId, m.body).filter((i) => i.blocking)) out.push(make(ctx, 'governance', `leak:${m.id}:${issue.code}`, 'critical', `Message to ${m.to} cannot be approved`, issue.message, [{ type: 'message', id: m.id, label: m.subject }], 'Remove the flagged text.'));
    if (blockers.length && ctx.slice.estate?.stage !== 'Completed') out.push(make(ctx, 'governance', `blockers:${blockers.map((b) => b.code).join()}`, 'info', `Distribution approval is blocked by ${blockers.length} item${blockers.length > 1 ? 's' : ''}`, blockers.map((b) => b.message).join(' '), [{ type: 'estate', id: ctx.estateId, label: ctx.slice.estate?.name ?? '' }], 'Clear each blocker, then request review.', `/distributions?estate=${ctx.estateId}`));
    return { findings: out, refs: [...ctx.slice.messages.map((m) => m.id), ...ctx.slice.documents.map((d) => d.id)], result: `${blockers.length} approval blockers; case isolation confirmed for ${ctx.slice.estate?.caseId}` };
  },
};
export const SPECIALISTS: Specialist[] = [intake, evidence, timeline, financial, communication, governance];

export interface MessageIssue { code: string; message: string; blocking: boolean }
/** Used by the Governance Agent and by the approval gate, so a person cannot approve a message that leaks another allocation. */
export function checkMessage(s: AppState, estateId: string, beneficiaryId: string, body: string): MessageIssue[] {
  const e = estateSlice(s, estateId), t = computeTotals(e.assets, e.obligations, e.beneficiaries), out: MessageIssue[] = [];
  const own = t.allocations.find((a) => a.beneficiaryId === beneficiaryId);
  for (const o of t.allocations.filter((a) => a.beneficiaryId !== beneficiaryId)) {
    const amount = o.cents > 0 && o.cents !== own?.cents && (body.includes(usd(o.cents)) || body.includes(usd(o.cents, true)));
    const nearShare = body.split(/(?<=[.!?\n])\s+/).some((x) => (x.includes(o.name) || x.includes(o.name.split(' ')[0])) && /(\d+(\.\d+)?\s?%|\$\s?\d)/.test(x));
    if (amount || nearShare) out.push({ code: `disclosure:${o.beneficiaryId}`, message: `The text appears to disclose ${o.name}'s private allocation.`, blocking: true });
  }
  if (/\b\d{8,17}\b/.test(body)) out.push({ code: 'account', message: 'The text contains what looks like a full account number.', blocking: true });
  if (/\b(guarantee[ds]?|you are entitled|will definitely|legally entitled)\b/i.test(body)) out.push({ code: 'assertion', message: 'The text states an entitlement or guarantee that no record supports.', blocking: true });
  if (!/not (?:constitute )?legal advice/i.test(body)) out.push({ code: 'notice', message: 'The text has no "not legal advice" notice.', blocking: false });
  if (!body.trim()) out.push({ code: 'empty', message: 'The message is empty.', blocking: true });
  return out;
}

/** Runs each enabled specialist over live records, isolates failures, and records an observable trace. */
export function runSpecialists(state: AppState, estateId: string, only?: AgentId[]): { findings: AgentFinding[]; trace: TraceStep[] } {
  const slice = estateSlice(state, estateId), ctx: AgentContext = { state, estateId, slice, totals: computeTotals(slice.assets, slice.obligations, slice.beneficiaries) };
  const findings: AgentFinding[] = [], trace: TraceStep[] = [];
  for (const a of SPECIALISTS.filter((x) => !only || only.includes(x.id))) {
    if (!state.settings.agents[a.id]) { trace.push({ agent: a.id, name: a.name, status: 'skipped', ms: 0, refs: [], result: 'Disabled by an administrator' }); continue; }
    const t0 = performance.now();
    try {
      const r = a.run(ctx);
      // Output validation: a finding without a source reference is dropped, never shown.
      const valid = r.findings.filter((f) => f.refs.length && f.estateId === estateId);
      findings.push(...valid);
      trace.push({ agent: a.id, name: a.name, status: 'completed', ms: performance.now() - t0, refs: r.refs, result: `${r.result}. ${valid.length} finding${valid.length === 1 ? '' : 's'}.` });
    } catch (err) {
      trace.push({ agent: a.id, name: a.name, status: 'failed', ms: performance.now() - t0, refs: [], result: err instanceof Error ? err.message : 'Unknown error' });
    }
  }
  const rank = { critical: 0, warning: 1, info: 2 };
  return { findings: findings.sort((a, b) => rank[a.severity] - rank[b.severity]), trace };
}
