import type { AgentId, AppState, Ref, TraceStep } from '@/domain/types';
import { approvalBlockers, emptyAdjustments, estateSlice, simulate, totalsFor } from '@/domain/finance';
import { nextBestAction, valuationConflicts } from '@/domain/readiness';
import { daysUntil, dueLabel, fmtDate, parseMoney, pct, usd } from '@/domain/util';
import { runSpecialists } from './agents';
import { beneficiaryUpdate } from './drafts';
import { isInjection } from './extract';
import { search } from './retrieval';

export type Intent = 'blockers' | 'summarize-will' | 'missing-evidence' | 'deadlines' | 'allocation' | 'draft-update' | 'what-if' | 'conflicts' | 'totals' | 'next-action' | 'obligations' | 'retrieve' | 'refused';
export interface SessionTurn { question: string; intent: Intent; beneficiaryId?: string; amountCents?: number }
export interface Answer {
  text: string; bullets: string[]; refs: Ref[]; actions: { label: string; link: string }[]; intent: Intent; trace: TraceStep[]; confidence: 'high' | 'medium' | 'insufficient';
  mode: 'Local Rules' | 'Live AI'; beneficiaryId?: string; amountCents?: number; draft?: { beneficiaryId: string; subject: string; body: string };
}
export const SUGGESTED = ['What is blocking this estate?', 'Summarize the will.', 'Which assets lack evidence?', 'What deadlines are approaching?', "Explain Olivia's distribution.", 'Draft a beneficiary update.', 'What if property value falls by $75,000?', 'Are there conflicting valuations?'];

const RULES: [Intent, RegExp][] = [
  ['what-if', /\bwhat (if|changes|happens)\b|\bsimulat|\bscenario\b/i], ['draft-update', /\b(draft|write|compose|prepare)\b.*\b(update|message|letter|email)\b/i], ['conflicts', /\bconflict|\bdisagree|\bdifferent valuations?\b|\binconsisten/i],
  ['missing-evidence', /\b(lack|missing|without|need)\b.*\b(evidence|documents?|proof|statements?)\b|\bevidence\b.*\b(missing|lack)/i], ['summarize-will', /\b(summar\w+|explain|what does)\b.*\b(will|testament)\b/i],
  ['blockers', /\bblock|\bholding up\b|\bpreventing\b|\bwhy can.?t\b/i], ['deadlines', /\bdeadlines?\b|\bdue\b|\boverdue\b|\bupcoming\b|\bapproaching\b/i], ['obligations', /\b(debts?|liabilit\w+|obligations?|creditors?|owe[sd]?)\b/i],
  ['allocation', /\b(distribution|allocation|share|inherit\w*|receive|percentage)\b/i], ['totals', /\b(total|worth|value|distributable|net)\b.*\b(estate|assets?)?\b/i], ['next-action', /\b(next|should (i|we) do|priorit)/i],
];

/** ORCHESTRATOR: interpret, retrieve, select specialists, combine, validate, recommend. Pure function of current state plus session turns. */
export function answer(s: AppState, estateId: string, question: string, history: SessionTurn[] = []): Answer {
  const t0 = performance.now(), e = estateSlice(s, estateId), est = e.estate!, q = `?estate=${estateId}`, last = history[history.length - 1];
  const trace: TraceStep[] = [];
  const step = (agent: AgentId, name: string, refs: string[], result: string, from: number) => trace.push({ agent, name, status: 'completed', ms: performance.now() - from, refs, result });
  const finish = (a: Partial<Answer> & Pick<Answer, 'text' | 'intent'>): Answer => {
    const r: Answer = { bullets: [], refs: [], actions: [], confidence: 'high', mode: 'Local Rules', trace, ...a };
    if (s.settings.agents.governance) step('governance', 'Governance Agent', r.refs.map((x) => x.id), r.refs.length ? `${r.refs.length} citations attached. Case isolation confirmed.` : 'No citation is available. The answer states this limit.', performance.now());
    return r;
  };
  if (isInjection(question)) return finish({ intent: 'refused', confidence: 'insufficient', text: 'That request asks me to override safeguards or reveal protected information. I cannot do that. I can answer questions about this estate from its records.' });
  const other = s.estates.find((x) => x.id !== estateId && question.toLowerCase().includes(x.decedent.toLowerCase().split(' ').pop()!) && !est.decedent.toLowerCase().includes(x.decedent.toLowerCase().split(' ').pop()!));
  if (other) return finish({ intent: 'refused', confidence: 'insufficient', text: `This conversation is limited to the ${est.name}. Records from another estate are not available here. Switch estates with the estate selector to ask about it.` });

  const person = e.beneficiaries.find((b) => new RegExp(`\\b${b.name.split(' ')[0]}\\b`, 'i').test(question));
  let intent = RULES.find(([, re]) => re.test(question))?.[0] ?? 'retrieve';
  const followUp = /^(and|what about|how about|same for|now|also)\b/i.test(question.trim()) || question.trim().split(/\s+/).length <= 4;
  if (last && followUp && (intent === 'retrieve' || intent === 'totals') && (person || parseAmount(question))) intent = last.intent;
  else if (intent === 'retrieve' && person && /explain|how much|about/i.test(question)) intent = 'allocation';
  const who = person ?? (followUp || /\b(him|her|them|their|his)\b/i.test(question) ? e.beneficiaries.find((b) => b.id === last?.beneficiaryId) : undefined);
  step('orchestrator', 'Orchestrator', [estateId], `Intent: ${intent}${who ? `; person: ${who.name}` : ''}${last ? `; context: ${history.length} earlier turn${history.length > 1 ? 's' : ''}` : ''}`, t0);

  const specialist = (id: AgentId) => { const r = runSpecialists(s, estateId, [id]); trace.push(...r.trace); return r; };
  const disabled = (id: Exclude<AgentId, 'orchestrator'>) => !s.settings.agents[id];
  const off = (name: string) => { trace.push({ agent: 'orchestrator', name, status: 'skipped', ms: 0, refs: [], result: 'Disabled by an administrator' }); return finish({ intent, confidence: 'insufficient', text: `The ${name} is disabled by an administrator, so I cannot answer this question.` }); };

  switch (intent) {
    case 'blockers': {
      const b = approvalBlockers(s, estateId), late = specialist('timeline').findings.filter((f) => f.severity === 'critical'), n = nextBestAction(s, estateId);
      return finish({ intent, text: b.length || late.length ? `${b.length} item${b.length === 1 ? '' : 's'} block${b.length === 1 ? 's' : ''} distribution approval, and ${late.length} task${late.length === 1 ? ' is' : 's are'} overdue. Start with: ${n.title}.` : 'Nothing blocks this estate on current records.', bullets: [...b.map((x) => x.message), ...late.map((f) => `${f.title}. ${f.detail}`)],
        refs: [...specialist('evidence').findings.filter((f) => f.severity === 'critical').flatMap((f) => f.refs), ...late.flatMap((f) => f.refs), ...e.obligations.filter((o) => o.kind === 'liability' && !o.verified).map((o) => ({ type: 'obligation' as const, id: o.id, label: o.name }))], actions: [{ label: n.cta, link: n.link }, { label: 'See approval checks', link: `/distributions${q}` }] });
    }
    case 'summarize-will': {
      const w = e.documents.find((d) => d.category === 'Will' && d.status !== 'missing');
      if (!w) return finish({ intent, confidence: 'insufficient', text: 'No will is on file for this estate, so I cannot summarize it.', refs: e.documents.filter((d) => d.category === 'Will').map((d) => ({ type: 'document', id: d.id, label: `${d.title} (missing)` })) });
      const t1 = performance.now(), sec = w.sections.map((x, i) => ({ ...x, i })).filter((x) => !isInjection(x.text));
      step('intake', 'Intake Agent', [w.id], `${sec.length} passages read`, t1);
      return finish({ intent, text: `"${w.title}" (version ${w.version}, ${w.status}) has ${sec.length} passages. This is a summary of its text, not a legal interpretation.`, bullets: sec.filter((x) => !/declaration|signature/i.test(x.heading)).map((x) => `${x.heading}: ${x.text}`), refs: sec.map((x) => ({ type: 'document', id: w.id, label: `${w.title}, ${x.heading}`, section: x.i, quote: x.text })), actions: [{ label: 'Open the will', link: `/documents${q}&doc=${w.id}` }] });
    }
    case 'missing-evidence': {
      if (disabled('evidence')) return off('Evidence Agent');
      const f = specialist('evidence').findings.filter((x) => x.key.startsWith('noevidence') || x.key.startsWith('missingdoc'));
      return finish({ intent, text: f.length ? `${f.length} item${f.length > 1 ? 's need' : ' needs'} evidence.` : 'Every included asset has at least one document on file.', bullets: f.map((x) => `${x.title}. ${x.detail}`), refs: f.length ? f.flatMap((x) => x.refs) : e.documents.filter((d) => d.status !== 'missing').map((d) => ({ type: 'document', id: d.id, label: d.title })), actions: [{ label: 'Open documents', link: `/documents${q}` }] });
    }
    case 'conflicts': {
      if (disabled('evidence')) return off('Evidence Agent');
      specialist('evidence');
      const c = valuationConflicts(s, estateId);
      return finish({ intent, text: c.length ? `Yes. ${c.length} asset${c.length > 1 ? 's have' : ' has'} conflicting valuations.` : 'No. The documents on file agree on every asset they value.', bullets: c.flatMap((x) => [`${x.asset.name} is recorded at ${usd(x.asset.valueCents)}. The sources differ by ${usd(x.spreadCents)}.`, ...x.values.map((v) => `${v.title}: ${usd(v.cents)}`)]), refs: c.flatMap((x) => [{ type: 'asset' as const, id: x.asset.id, label: x.asset.name }, ...x.values.map((v) => ({ type: 'document' as const, id: v.docId, label: v.title, section: v.section }))]), actions: c[0] ? [{ label: 'Compare evidence', link: `/assets${q}&record=${c[0].asset.id}` }] : [] });
    }
    case 'deadlines': {
      if (disabled('timeline')) return off('Timeline Agent');
      specialist('timeline');
      const due = [...e.tasks.filter((t) => t.status !== 'done').map((t) => ({ type: 'task' as const, id: t.id, title: t.title, due: t.due, owner: t.owner })), ...e.filings.filter((f) => f.stage < 3).map((f) => ({ type: 'filing' as const, id: f.id, title: `Filing: ${f.title}`, due: f.due, owner: est.attorney }))].sort((a, b) => a.due.localeCompare(b.due));
      const near = due.filter((d) => daysUntil(d.due) <= s.settings.reminderDays), show = near.length ? near : due.slice(0, 3);
      return finish({ intent, text: near.length ? `${near.length} item${near.length > 1 ? 's are' : ' is'} overdue or due within ${s.settings.reminderDays} days. These dates were entered by people. I do not infer legal deadlines.` : `Nothing is due within ${s.settings.reminderDays} days.`, bullets: show.map((d) => `${d.title}: ${fmtDate(d.due)} (${dueLabel(d.due).toLowerCase()}). Owner: ${d.owner}.`), refs: show.map((d) => ({ type: d.type, id: d.id, label: d.title })), actions: [{ label: 'Open timeline', link: `/timeline${q}` }] });
    }
    case 'allocation': {
      if (disabled('financial')) return off('Financial Agent');
      specialist('financial');
      const t = totalsFor(s, estateId), rows = who ? t.allocations.filter((a) => a.beneficiaryId === who.id) : t.allocations;
      if (!rows.length) return finish({ intent, confidence: 'insufficient', text: 'No beneficiary allocation is recorded for this estate.' });
      return finish({ intent, beneficiaryId: who?.id, text: who ? `${who.name}'s projected distribution is ${usd(rows[0].cents)}: ${pct(rows[0].shareBps)} of ${usd(t.distributableCents)}. It is an estimate, not an entitlement.` : `The projected distributable estate is ${usd(t.distributableCents)}.`,
        bullets: [`${usd(t.grossCents)} included assets, less ${usd(t.liabilitiesCents)} liabilities, ${usd(t.expensesCents)} expenses and ${usd(t.reservesCents)} reserves = ${usd(t.netCents)}.`, ...rows.map((a) => { const b = e.beneficiaries.find((x) => x.id === a.beneficiaryId)!; return `${a.name}: ${pct(a.shareBps)} = ${usd(a.cents)}. ${b.instruction ? `Source: ${b.instruction}.` : 'No supporting instruction is linked.'}`; }), `Approval status: ${e.approval?.status ?? 'Draft'}.`],
        refs: rows.flatMap((a) => { const b = e.beneficiaries.find((x) => x.id === a.beneficiaryId)!, d = e.documents.find((x) => x.id === b.instructionDocId); return [{ type: 'beneficiary' as const, id: b.id, label: b.name }, ...(d ? [{ type: 'document' as const, id: d.id, label: d.title, section: Math.max(0, d.sections.findIndex((x) => /residue/i.test(x.heading))) }] : [])]; }), actions: [{ label: 'Open distribution', link: `/distributions${q}` }] });
    }
    case 'draft-update': {
      if (disabled('communication')) return off('Communication Agent');
      const b = who ?? e.beneficiaries.find((x) => !e.messages.some((m) => m.beneficiaryId === x.id && m.status === 'simulated outbox')) ?? e.beneficiaries[0];
      if (!b) return finish({ intent, confidence: 'insufficient', text: 'No beneficiary is recorded, so there is no one to write to.' });
      const t1 = performance.now(), d = beneficiaryUpdate(s, estateId, b);
      step('communication', 'Communication Agent', [b.id], `Draft for ${b.name} uses only that person's facts`, t1);
      return finish({ intent, beneficiaryId: b.id, text: `Here is a draft for ${b.name}. A person must review it before it enters the simulated outbox.`, bullets: [], draft: { beneficiaryId: b.id, ...d }, refs: [{ type: 'beneficiary', id: b.id, label: b.name }, { type: 'estate', id: estateId, label: est.name }], actions: [{ label: 'Edit in communications', link: `/communications${q}&compose=${b.id}` }] });
    }
    case 'what-if': {
      if (disabled('financial')) return off('Financial Agent');
      const amount = parseAmount(question) ?? 7500000, adj = emptyAdjustments();
      const claim = /claim|creditor|debt/i.test(question), reserve = /reserve/i.test(question), expense = /expense|cost|fee/i.test(question), up = /\b(rise|rises|increase|increases|more|higher|gain)\b/i.test(question);
      const prop = e.assets.filter((a) => a.inclusion === 'included' && a.category === 'Real property').sort((a, b) => b.valueCents - a.valueCents)[0] ?? e.assets.filter((a) => a.inclusion === 'included').sort((a, b) => b.valueCents - a.valueCents)[0];
      let what: string;
      if (reserve) { adj.reserveDeltaCents = amount; what = `Reserves increase by ${usd(amount)}`; } else if (claim) { adj.extraClaimsCents = amount; what = `A new ${usd(amount)} claim is added`; } else if (expense) { adj.extraExpensesCents = amount; what = `Expenses increase by ${usd(amount)}`; }
      else { if (!prop) return finish({ intent, confidence: 'insufficient', text: 'No included asset is available to simulate.' }); adj.assetValues[prop.id] = Math.max(0, prop.valueCents + (up ? amount : -amount)); what = `${prop.name} moves from ${usd(prop.valueCents)} to ${usd(adj.assetValues[prop.id])}`; }
      const t1 = performance.now(), base = totalsFor(s, estateId), sim = simulate(e, adj, estateId).totals;
      step('financial', 'Financial Agent', [...e.assets.map((a) => a.id)], `Simulated ${usd(sim.distributableCents)}; original records unchanged`, t1);
      const preset = reserve ? 'reserve' : claim ? 'claim' : expense ? 'expense' : up ? 'property-up' : 'property';
      return finish({ intent, amountCents: amount, text: `${what}. The projected distributable estate changes from ${usd(base.distributableCents)} to ${usd(sim.distributableCents)}. Original records did not change.`, bullets: sim.allocations.map((a) => { const b = base.allocations.find((x) => x.beneficiaryId === a.beneficiaryId)!; return `${a.name}: ${usd(b.cents)} to ${usd(a.cents)} (${usd(a.cents - b.cents)})`; }), refs: [...(prop && !reserve && !claim && !expense ? [{ type: 'asset' as const, id: prop.id, label: prop.name }] : []), { type: 'estate', id: estateId, label: est.name }], actions: [{ label: 'Open in simulator', link: `/distributions${q}&tab=simulator&preset=${preset}&amount=${amount}` }] });
    }
    case 'obligations': {
      specialist('financial');
      const t = totalsFor(s, estateId), live = e.obligations.filter((o) => o.status !== 'settled');
      return finish({ intent, text: `Recorded liabilities total ${usd(t.liabilitiesCents)}. ${usd(t.pendingCents)} is pending or disputed and is still deducted in full.`, bullets: live.map((o) => `${o.name}: ${usd(o.amountCents)} (${o.kind}, ${o.status}${o.verified ? '' : ', not verified'})`), refs: live.map((o) => ({ type: 'obligation', id: o.id, label: o.name })), actions: [{ label: 'Open financial inventory', link: `/assets${q}&tab=obligations` }] });
    }
    case 'totals': {
      specialist('financial');
      const t = totalsFor(s, estateId);
      return finish({ intent, text: `Included assets total ${usd(t.grossCents)}. The projected distributable estate is ${usd(t.distributableCents)}.`, bullets: [`Liabilities ${usd(t.liabilitiesCents)}, expenses ${usd(t.expensesCents)}, reserves ${usd(t.reservesCents)}.`, `Liquid funds: ${usd(t.liquidCents)}.`], refs: e.assets.filter((a) => a.inclusion === 'included').map((a) => ({ type: 'asset', id: a.id, label: a.name })), actions: [{ label: 'Open financial inventory', link: `/assets${q}` }] });
    }
    case 'next-action': { const n = nextBestAction(s, estateId); return finish({ intent, text: `${n.title}. ${n.why}`, bullets: n.evidence, refs: [{ type: 'estate', id: estateId, label: est.name }], actions: [{ label: n.cta, link: n.link }] }); }
    default: {
      const t1 = performance.now(), hits = search(s, estateId, question).filter((h) => !isInjection(h.text)), good = hits.filter((h) => h.score >= Math.max(1.6, hits[0]?.score * 0.45)).slice(0, 4);
      step('evidence', 'Evidence Agent', good.map((h) => h.docId), `${hits.length} passages ranked, ${good.length} used`, t1);
      if (!good.length) return finish({ intent, confidence: 'insufficient', text: 'The records for this estate do not contain enough evidence to answer that. Add a supporting document, or ask about blockers, deadlines, evidence or distributions.', actions: [{ label: 'Add a document', link: `/documents${q}&add=1` }] });
      return finish({ intent, confidence: good[0].score > 4 ? 'high' : 'medium', text: `I found ${good.length} relevant passage${good.length > 1 ? 's' : ''} in this estate's records.`, bullets: good.map((h) => `${h.docTitle}, ${h.heading}: "${h.text.length > 260 ? `${h.text.slice(0, 257)}...` : h.text}"`), refs: good.map((h) => ({ type: h.refType, id: h.docId, label: `${h.docTitle}, ${h.heading}`, section: h.section, quote: h.text })) });
    }
  }
}
function parseAmount(q: string): number | undefined {
  const m = q.match(/\$?\s?(\d[\d,]*(?:\.\d{1,2})?)\s?(k|thousand|m|million)?\b/i);
  if (!m) return undefined;
  const c = parseMoney(m[1]);
  if (c == null) return undefined;
  const u = m[2]?.toLowerCase();
  return u ? c * (u.startsWith('k') || u.startsWith('t') ? 1000 : 1_000_000) : c;
}
