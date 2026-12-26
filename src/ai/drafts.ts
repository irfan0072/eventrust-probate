import type { AppState, Beneficiary, Tone } from '@/domain/types';
import { FILING_STAGES } from '@/domain/types';
import { approvalBlockers, estateSlice, totalsFor } from '@/domain/finance';
import { readiness } from '@/domain/readiness';
import { dueLabel, fmtDate, isoDate, pct, usd } from '@/domain/util';

export const REVIEW_NOTICE = 'PROFESSIONAL REVIEW REQUIRED';
export const DISCLAIMER = 'EverTrust provides administrative assistance and illustrative financial projections. Legal decisions require qualified professional review.';
export const TEMPLATES = ['Estate inventory', 'Beneficiary update', 'Creditor acknowledgement', 'Bank information request', 'Court filing checklist', 'Distribution statement', 'Executor progress report', 'Case handover summary'] as const;
export type Template = (typeof TEMPLATES)[number];

/** COMMUNICATION AGENT: builds a recipient-specific message from approved facts about that recipient only. */
export function beneficiaryUpdate(s: AppState, estateId: string, b: Beneficiary, tone: Tone = 'Warm'): { subject: string; body: string } {
  const e = estateSlice(s, estateId), t = totalsFor(s, estateId), est = e.estate!, first = b.name.split(' ')[0];
  const mine = t.allocations.find((a) => a.beneficiaryId === b.id), approved = e.approval?.status === 'Approved simulation';
  const waiting = e.documents.filter((d) => d.required && d.status === 'missing').map((d) => d.title.toLowerCase());
  const next = e.tasks.filter((x) => x.status !== 'done' && x.status !== 'blocked').sort((a, c) => a.due.localeCompare(c.due)).find((x) => !e.beneficiaries.some((o) => o.id !== b.id && x.title.includes(o.name)));
  const share = mine && b.shareBps ? `Based on current records, your recorded share is ${pct(b.shareBps)}, which projects to ${usd(mine.cents)}. This is an estimate${approved ? '' : ' and has not been approved'}. It can change as assets and obligations are confirmed.` : 'Your share has not been recorded yet, so we cannot provide an estimate.';
  const status = `The estate is at the ${est.stage.toLowerCase()} stage.${waiting.length ? ` We are still waiting for the ${waiting.join(' and the ')}.` : ' The required documents are on file.'}`;
  const step = next ? `The next step is: ${next.title.toLowerCase()} (planned for ${fmtDate(next.due)}).` : 'No further steps are scheduled at present.';
  const verify = b.verified ? '' : 'We also need to confirm your identity. We will contact you about which documents to bring.';
  const parts = tone === 'Concise' ? [`${first},`, status, share, step, verify, 'For information only. Not legal advice.', 'Estate administration team']
    : tone === 'Formal' ? [`Dear ${b.name},`, `We write regarding the ${est.name}, case ${est.caseId}.`, status, share, step, verify, 'This letter is provided for information only and is not legal advice.', 'Yours sincerely,\nThe estate administration team']
      : [`Dear ${first},`, `We know this is a difficult time, and we want to keep you informed about the ${est.name}.`, status, share, step, verify, 'If anything is unclear, please reply and we will be glad to explain. This message is for information only and is not legal advice.', 'With kind regards,\nThe estate administration team'];
  return { subject: `Update on the ${est.name}`, body: parts.filter(Boolean).join('\n\n') };
}

export function generateDraft(s: AppState, estateId: string, template: Template, beneficiaryId?: string): { title: string; body: string } {
  const e = estateSlice(s, estateId), est = e.estate!, t = totalsFor(s, estateId), r = readiness(s, estateId);
  const head = [`${template.toUpperCase()}`, REVIEW_NOTICE, '', `${est.name}`, `Case: ${est.caseId}`, `Jurisdiction: ${est.jurisdiction}`, `Executor: ${est.executor}`, `Attorney: ${est.attorney}`, `Prepared: ${fmtDate(isoDate(new Date()))}`, ''];
  const foot = ['', '---', DISCLAIMER, 'Synthetic demonstration data.'];
  const missing = e.documents.filter((d) => d.status === 'missing'), blockers = approvalBlockers(s, estateId);
  const list = (xs: string[], none: string) => (xs.length ? xs.map((x) => `- ${x}`) : [`- ${none}`]);
  const wrap = (body: string[]) => ({ title: `${template}: ${est.decedent}`, body: [...head, ...body, ...foot].join('\n') });
  const tasks = e.tasks.filter((x) => x.status !== 'done').sort((a, b) => a.due.localeCompare(b.due)).map((x) => `${x.title}. Owner: ${x.owner}. ${dueLabel(x.due)}. Status: ${x.status}.`);
  switch (template) {
    case 'Estate inventory': return wrap(['INCLUDED ASSETS', ...list(e.assets.filter((a) => a.inclusion === 'included').map((a) => `${a.name} (${a.category}): ${usd(a.valueCents)}. ${a.verified ? 'Verified' : 'NOT VERIFIED'}. Evidence: ${a.evidenceIds.map((id) => e.documents.find((d) => d.id === id)).filter((d) => d && d.status !== 'missing').map((d) => d!.title).join(', ') || 'none on file'}.`), 'None recorded'), '', `Gross included assets: ${usd(t.grossCents)}`, '', 'EXCLUDED OR UNRESOLVED', ...list(e.assets.filter((a) => a.inclusion !== 'included').map((a) => `${a.name}: ${usd(a.valueCents)} (${a.inclusion}). ${a.note}`), 'None recorded')]);
    case 'Beneficiary update': { const b = e.beneficiaries.find((x) => x.id === beneficiaryId) ?? e.beneficiaries[0]; if (!b) return wrap(['No beneficiary is recorded for this estate.']); const m = beneficiaryUpdate(s, estateId, b); return { title: `Beneficiary update: ${b.name}`, body: [REVIEW_NOTICE, '', m.body, ...foot].join('\n') }; }
    case 'Creditor acknowledgement': { const o = e.obligations.find((x) => x.kind === 'liability' && !x.verified) ?? e.obligations.find((x) => x.kind === 'liability'); return wrap(o ? [`To: ${o.creditor || '[creditor name]'}`, '', `We acknowledge receipt of your notice regarding ${o.name}, in the stated amount of ${usd(o.amountCents)}.`, '', 'This acknowledgement does not accept the claim. Please send copies of the invoices, the dates of service and any agreement you rely on, so the claim can be reviewed.', '', `Current record status: ${o.status}${o.verified ? ', verified' : ', not verified'}.`] : ['No creditor obligation is recorded.']); }
    case 'Bank information request': return wrap(['To: [financial institution]', '', 'Please provide the following for each account listed:', '- Balance on the date of death', '- Statement covering the date of death', '- Account ownership and any named beneficiary', '', `Date of death: ${fmtDate(est.dateOfDeath)}`, 'Accounts:', ...list(e.assets.filter((a) => a.account).map((a) => `${a.name}, reference ${a.account}`), '[account reference]'), '', 'Enclose proof of the executor appointment before sending.']);
    case 'Court filing checklist': return wrap(['FILINGS', ...list(e.filings.map((f) => `${f.title}: ${FILING_STAGES[f.stage]}. ${f.stage < 3 ? dueLabel(f.due) : `Reference ${f.reference || 'not entered'}`}.`), 'None recorded'), '', 'DOCUMENTS', ...e.documents.filter((d) => d.required).map((d) => `[${d.status === 'missing' ? ' ' : 'x'}] ${d.title}`), '', 'BEFORE FILING', '[ ] Attorney has confirmed the requirements that apply', '[ ] Figures match the current inventory', '[ ] Filing reference entered by hand after submission', '', 'EverTrust does not submit documents to any court.']);
    case 'Distribution statement': return wrap([`Status: ${e.approval?.status ?? 'Draft'}`, '', `Gross included assets: ${usd(t.grossCents)}`, `Less liabilities: ${usd(t.liabilitiesCents)}`, `Less administration expenses: ${usd(t.expensesCents)}`, `Less reserves: ${usd(t.reservesCents)}`, `Projected distributable estate: ${usd(t.distributableCents)}`, '', 'PROJECTED ALLOCATIONS', ...list(t.allocations.map((a) => `${a.name}: ${pct(a.shareBps)} = ${usd(a.cents)}`), 'None recorded'), `Reconciliation: allocations total ${usd(t.allocations.reduce((n, a) => n + a.cents, 0))}`, '', 'BLOCKERS', ...list(blockers.map((b) => b.message), 'None'), '', 'No payment has been or will be made by EverTrust.']);
    case 'Executor progress report': return wrap([`Stage: ${est.stage}`, `Readiness: ${r.score} of 100`, `Projected distributable estate: ${usd(t.distributableCents)}`, '', 'READINESS DETAIL', ...r.parts.map((p) => `- ${p.label}: ${Math.round(p.score * 100)}% (weight ${p.weight}%)`), '', 'OPEN TASKS', ...list(tasks, 'None'), '', 'MISSING DOCUMENTS', ...list(missing.map((d) => d.title), 'None')]);
    case 'Case handover summary': return wrap([`Stage: ${est.stage}`, `Notes: ${est.notes || 'None'}`, '', 'PEOPLE', ...list(e.beneficiaries.map((b) => `${b.name}, ${b.relationship}, prefers ${b.preference.toLowerCase()}`), 'None recorded'), '', 'OPEN TASKS', ...list(tasks, 'None'), '', 'RISKS AND BLOCKERS', ...list(blockers.map((b) => b.message), 'None'), '', 'APPROVED CASE MEMORY', ...list(s.memory.filter((m) => m.estateId === estateId && m.approved).map((m) => `${m.fact} (source: ${m.source})`), 'None')]);
  }
}
