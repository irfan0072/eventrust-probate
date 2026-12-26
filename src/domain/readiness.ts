import type { AppState } from './types';
import { approvalBlockers, estateSlice, findDuplicates } from './finance';
import { daysUntil, dueLabel, usd } from './util';

export interface ReadinessPart { key: string; label: string; weight: number; score: number; missing: { text: string; link: string }[]; improve: string }
export interface Readiness { score: number; parts: ReadinessPart[] }
const ratio = (ok: number, total: number) => (total ? ok / total : 1);
/** An estate with nothing recorded is not ready, so an empty group scores zero and says what to add. */
const EMPTY = { documents: 'No documents or assets are recorded', financial: 'No assets or liabilities are recorded', review: 'Nothing has been submitted for review' };

/** Weighted readiness derived only from live records: 30 / 25 / 20 / 15 / 10. */
export function readiness(s: AppState, estateId: string): Readiness {
  const e = estateSlice(s, estateId), q = `?estate=${estateId}`;
  const onFile = new Set(e.documents.filter((d) => d.status !== 'missing').map((d) => d.id));
  const required = e.documents.filter((d) => d.required);
  const included = e.assets.filter((a) => a.inclusion === 'included');
  const evidenced = included.filter((a) => a.evidenceIds.some((id) => onFile.has(id)));
  const fin = [...e.assets.filter((a) => a.inclusion !== 'excluded'), ...e.obligations.filter((o) => o.kind !== 'reserve')];
  const dated = [...e.tasks.map((t) => ({ title: t.title, due: t.due, done: t.status === 'done' })), ...e.filings.map((f) => ({ title: f.title, due: f.due, done: f.stage >= 3 }))];
  const late = dated.filter((t) => !t.done && daysUntil(t.due) < 0);
  const shares = e.beneficiaries.reduce((n, b) => n + b.shareBps, 0);
  const benChecks = e.beneficiaries.flatMap((b) => [
    { ok: b.verified, text: `${b.name}: identity not verified` }, { ok: !!b.email, text: `${b.name}: no contact address` },
    { ok: !!b.instructionDocId && onFile.has(b.instructionDocId), text: `${b.name}: no supporting instruction` },
  ]);
  benChecks.push({ ok: e.beneficiaries.length > 0 && shares === 10000, text: `Percentages total ${(shares / 100).toFixed(2)}%, not 100%` });
  const reviews = [
    ...e.documents.filter((d) => d.status !== 'missing').map((d) => ({ ok: d.status === 'reviewed', text: `Review "${d.title}"`, link: `/documents${q}&doc=${d.id}` })),
    ...e.messages.filter((m) => m.status === 'in review').map((m) => ({ ok: false, text: `Message to ${m.to} awaits review`, link: `/communications${q}&message=${m.id}` })),
    ...e.findings.filter((f) => f.severity !== 'info').map((f) => ({ ok: f.status !== 'open', text: `Decide on finding: ${f.title}`, link: `/assistant${q}` })),
  ];
  const parts: ReadinessPart[] = [
    { key: 'documents', label: 'Document completeness', weight: 30, score: ratio(required.filter((d) => d.status !== 'missing').length + evidenced.length, required.length + included.length),
      missing: [...required.filter((d) => d.status === 'missing').map((d) => ({ text: `${d.title} has not been received`, link: `/documents${q}&doc=${d.id}` })),
        ...included.filter((a) => !evidenced.includes(a)).map((a) => ({ text: `${a.name} has no evidence on file`, link: `/assets${q}&record=${a.id}` }))],
      improve: 'Obtain missing documents and link them to the records they support.' },
    { key: 'financial', label: 'Financial verification', weight: 25, score: ratio(fin.filter((x) => x.verified).length, fin.length),
      missing: fin.filter((x) => !x.verified).map((x) => ({ text: `${x.name} is not verified`, link: `/assets${q}&record=${x.id}` })), improve: 'Compare each amount with its evidence, then mark it verified.' },
    { key: 'deadlines', label: 'Deadline readiness', weight: 20, score: ratio(dated.length - late.length, dated.length),
      missing: late.map((t) => ({ text: `${t.title}: ${dueLabel(t.due)}`, link: `/timeline${q}` })), improve: 'Complete or reschedule overdue work.' },
    { key: 'beneficiaries', label: 'Beneficiary completeness', weight: 15, score: ratio(benChecks.filter((c) => c.ok).length, benChecks.length),
      missing: benChecks.filter((c) => !c.ok).map((c) => ({ text: c.text, link: `/beneficiaries${q}` })), improve: 'Verify identities, contact details and instructions.' },
    { key: 'review', label: 'Human review', weight: 10, score: ratio(reviews.filter((r) => r.ok).length, reviews.length),
      missing: reviews.filter((r) => !r.ok).map(({ text, link }) => ({ text, link })), improve: 'Review documents, messages and open findings.' },
  ];
  const none: [string, boolean][] = [['documents', !required.length && !included.length], ['financial', !fin.length], ['review', !reviews.length]];
  for (const [key, empty] of none) if (empty) { const p = parts.find((x) => x.key === key)!; p.score = 0; p.missing = [{ text: EMPTY[key as keyof typeof EMPTY], link: key === 'financial' ? `/assets${q}` : `/documents${q}` }]; }
  return { score: Math.round(parts.reduce((n, p) => n + p.weight * p.score, 0)), parts };
}

export interface NextAction { title: string; why: string; evidence: string[]; link: string; cta: string }
/** Deterministic, explainable priority order over the estate's live records. */
export function nextBestAction(s: AppState, estateId: string): NextAction {
  const e = estateSlice(s, estateId), q = `?estate=${estateId}`;
  if (e.estate?.stage === 'Completed') return { title: 'Review the closed estate record', why: 'All recorded work is complete. The audit history stays available.', evidence: [`${e.tasks.length} tasks completed`], link: `/audit${q}`, cta: 'Open audit history' };
  const overdue = e.tasks.filter((t) => t.status !== 'done' && t.status !== 'blocked' && daysUntil(t.due) < 0).sort((a, b) => a.due.localeCompare(b.due))[0];
  if (overdue) return { title: overdue.title, why: `${dueLabel(overdue.due)}. It is the oldest overdue task that nothing else blocks.`, evidence: [`Owner: ${overdue.owner}`, ...overdue.evidenceIds.map((id) => e.documents.find((d) => d.id === id)?.title ?? '').filter(Boolean)], link: `/timeline${q}&task=${overdue.id}`, cta: 'Open task' };
  const missing = e.documents.find((d) => d.required && d.status === 'missing');
  if (missing) {
    const a = e.assets.find((x) => x.evidenceIds.includes(missing.id));
    return { title: `Obtain the ${missing.title.toLowerCase()}`, why: a ? `${a.name} (${usd(a.valueCents)}) has no other evidence, so approval is blocked.` : 'It is a required document.', evidence: [missing.title, ...(a ? [a.name] : [])], link: `/documents${q}&doc=${missing.id}`, cta: 'Open document' };
  }
  const conflict = valuationConflicts(s, estateId)[0];
  if (conflict) return { title: `Resolve conflicting valuations for ${conflict.asset.name}`, why: `Two documents differ by ${usd(conflict.spreadCents)}.`, evidence: conflict.values.map((v) => `${v.title}: ${usd(v.cents)}`), link: `/assets${q}&record=${conflict.asset.id}`, cta: 'Compare evidence' };
  const b = approvalBlockers(s, estateId)[0];
  if (b) return { title: 'Clear a distribution blocker', why: b.message, evidence: ['Distribution approval policy'], link: b.link, cta: 'Resolve' };
  const m = e.messages.find((x) => x.status === 'in review');
  if (m) return { title: `Review the message to ${m.to}`, why: 'It cannot enter the simulated outbox without human approval.', evidence: [m.subject], link: `/communications${q}&message=${m.id}`, cta: 'Review message' };
  if (e.approval?.status !== 'Approved simulation') return { title: e.approval?.status === 'Review requested' ? 'Decide on the distribution review' : 'Request distribution review', why: 'No blockers remain on the current figures.', evidence: ['All approval checks pass'], link: `/distributions${q}`, cta: 'Open distribution' };
  const next = e.tasks.filter((t) => t.status !== 'done').sort((x, y) => x.due.localeCompare(y.due))[0];
  return next ? { title: next.title, why: dueLabel(next.due), evidence: [`Owner: ${next.owner}`], link: `/timeline${q}&task=${next.id}`, cta: 'Open task' }
    : { title: 'Prepare the case handover summary', why: 'No open work remains.', evidence: [], link: `/documents${q}&tab=drafts`, cta: 'Open drafts' };
}

export interface ValuationConflict { asset: AppState['assets'][number]; values: { docId: string; title: string; cents: number; section: number }[]; spreadCents: number }
export function valuationConflicts(s: AppState, estateId: string): ValuationConflict[] {
  const e = estateSlice(s, estateId);
  return e.assets.flatMap((asset) => {
    const values = e.documents.filter((d) => d.status !== 'missing').flatMap((d) => d.valuations.filter((v) => v.assetId === asset.id).map((v) => ({ docId: d.id, title: d.title, cents: v.cents, section: v.section })));
    if (new Set(values.map((v) => v.cents)).size < 2) return [];
    const c = values.map((v) => v.cents);
    return [{ asset, values, spreadCents: Math.max(...c) - Math.min(...c) }];
  });
}

export interface Alert { id: string; estateId: string; severity: 'critical' | 'warning' | 'info'; title: string; detail: string; link: string }
/** Alerts are derived, never stored, so a settings or record change is reflected at once. */
export function alerts(s: AppState, estateId?: string): Alert[] {
  const out: Alert[] = [];
  for (const est of s.estates.filter((x) => (!estateId || x.id === estateId) && x.stage !== 'Completed')) {
    const e = estateSlice(s, est.id), q = `?estate=${est.id}`;
    const due = [...e.tasks.filter((t) => t.status !== 'done').map((t) => ({ id: t.id, title: t.title, due: t.due, link: `/timeline${q}&task=${t.id}` })),
      ...e.filings.filter((f) => f.stage < 3).map((f) => ({ id: f.id, title: f.title, due: f.due, link: `/timeline${q}&tab=filings` }))];
    for (const t of due) {
      const n = daysUntil(t.due);
      if (n < 0 && s.settings.rules.overdueCritical) out.push({ id: `late-${t.id}`, estateId: est.id, severity: 'critical', title: t.title, detail: `${dueLabel(t.due)} · ${est.decedent}`, link: t.link });
      else if (n >= 0 && n <= s.settings.reminderDays && s.settings.rules.reminders) out.push({ id: `due-${t.id}`, estateId: est.id, severity: 'warning', title: t.title, detail: `${dueLabel(t.due)} · ${est.decedent}`, link: t.link });
    }
    if (s.settings.rules.valuationConflict) valuationConflicts(s, est.id).forEach((c) => out.push({ id: `conflict-${c.asset.id}`, estateId: est.id, severity: 'warning', title: `Conflicting valuations: ${c.asset.name}`, detail: `${usd(c.spreadCents)} apart · ${est.decedent}`, link: `/assets${q}&record=${c.asset.id}` }));
    if (s.settings.rules.missingEvidence) e.documents.filter((d) => d.required && d.status === 'missing').forEach((d) => out.push({ id: `missing-${d.id}`, estateId: est.id, severity: 'warning', title: `${d.title} missing`, detail: est.decedent, link: `/documents${q}&doc=${d.id}` }));
    e.messages.filter((m) => m.status === 'in review').forEach((m) => out.push({ id: `msg-${m.id}`, estateId: est.id, severity: 'info', title: `Message to ${m.to} awaits review`, detail: est.decedent, link: `/communications${q}&message=${m.id}` }));
    if (e.beneficiaries.length && e.beneficiaries.reduce((n, b) => n + b.shareBps, 0) !== 10000) out.push({ id: `shares-${est.id}`, estateId: est.id, severity: 'critical', title: 'Beneficiary percentages do not total 100%', detail: est.decedent, link: `/beneficiaries${q}` });
    if (findDuplicates(e.assets).length) out.push({ id: `dup-${est.id}`, estateId: est.id, severity: 'warning', title: 'Possible duplicate asset records', detail: est.decedent, link: `/assets${q}` });
  }
  const rank = { critical: 0, warning: 1, info: 2 };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
}
