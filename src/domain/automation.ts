import type { AppState, Finding, RuleId, Task } from './types';
import { approvalBlockers, estateSlice, totalsFor } from './finance';
import { approvalChanges, endReview, type Person } from './approval';
import { demoPerson } from './permissions';
import { valuationConflicts } from './readiness';
import { dayOffset, daysUntil, uid, usd } from './util';

export const RULES: Record<RuleId, { name: string; trigger: string; action: string }> = {
  intakeChecklist: { name: 'Intake checklist', trigger: 'A new estate is created', action: 'Create the standard intake tasks' },
  missingEvidence: { name: 'Missing evidence task', trigger: 'A required document is missing', action: 'Create one verification task' },
  reminders: { name: 'Deadline reminders', trigger: 'A due date enters the reminder window', action: 'Raise a reminder' },
  overdueCritical: { name: 'Overdue escalation', trigger: 'An incomplete task passes its due date', action: 'Set priority to critical' },
  valuationConflict: { name: 'Valuation conflict finding', trigger: 'Two documents value one asset differently', action: 'Create a finding' },
  recalculate: { name: 'Recalculate and invalidate', trigger: 'A financial or beneficiary record changes', action: 'Recalculate allocations and invalidate affected approvals' },
  invalidShares: { name: 'Invalid percentage block', trigger: 'Beneficiary percentages do not total 100%', action: 'Block distribution approval' },
  unlockDependents: { name: 'Unlock dependent tasks', trigger: 'All prerequisites are complete', action: 'Open the dependent task' },
  simulatedOutbox: { name: 'Simulated outbox', trigger: 'A reviewed message is approved', action: 'Move it to the simulated outbox' },
};
/** Safety rules cannot be switched off: they protect the calculation and approval gates. */
export const LOCKED_RULES: RuleId[] = ['recalculate', 'invalidShares'];

const INTAKE = [
  ['Record the death certificate', 'high', 3], ['Locate and record the will', 'high', 5], ['Confirm the executor appointment', 'high', 10],
  ['List known assets and account references', 'medium', 14], ['List known creditors and expenses', 'medium', 14], ['Record beneficiary contact details', 'medium', 18],
] as const;

/**
 * Runs every enabled rule and returns a new state. Idempotent: each effect is keyed by a stable rule identifier,
 * so running it again on unchanged data produces no new tasks, findings or log entries.
 */
export function runAutomations(input: AppState, who: Person = demoPerson(input.role)): AppState {
  const s: AppState = { ...input, tasks: input.tasks.map((t) => ({ ...t })), findings: [...input.findings], ruleLog: [...input.ruleLog], approvals: input.approvals.map((a) => ({ ...a })), audit: [...input.audit] };
  const on = s.settings.rules, now = new Date().toISOString(), logged = new Set(s.ruleLog.map((l) => l.key));
  const log = (ruleId: RuleId, key: string, estateId: string, trigger: string, result: string) => {
    if (logged.has(key)) return;
    logged.add(key);
    s.ruleLog.unshift({ id: uid('log'), key, ruleId, estateId, trigger, action: RULES[ruleId].action, result, at: now });
  };
  const addTask = (ruleId: RuleId, key: string, t: Pick<Task, 'estateId' | 'title' | 'owner' | 'priority' | 'due'> & Partial<Task>, trigger: string) => {
    if (s.tasks.some((x) => x.ruleKey === key) || logged.has(key)) return;
    s.tasks.push({ id: uid('task'), status: 'open', dependsOn: [], evidenceIds: [], note: 'Created by automation', ...t, ruleKey: key });
    log(ruleId, key, t.estateId, trigger, `Task created: ${t.title}`);
  };
  for (const est of s.estates) {
    const e = estateSlice(s, est.id);
    if (on.intakeChecklist && est.stage === 'Intake' && !e.tasks.some((t) => !t.ruleKey))
      INTAKE.forEach(([title, priority, days], i) => addTask('intakeChecklist', `intake:${est.id}:${i}`, { estateId: est.id, title, owner: est.executor || 'Executor', priority, due: dayOffset(days) }, `Estate ${est.caseId} is in intake`));
    if (on.missingEvidence) e.documents.filter((d) => d.required && d.status === 'missing').forEach((d) =>
      addTask('missingEvidence', `evidence:${d.id}`, { estateId: est.id, title: `Obtain and verify: ${d.title}`, owner: est.executor, priority: 'high', due: dayOffset(7), evidenceIds: [d.id] }, `${d.title} is missing`));
    if (on.valuationConflict) valuationConflicts(s, est.id).forEach((c) => {
      const key = `conflict:${c.asset.id}:${c.values.map((v) => v.cents).sort((a, b) => a - b).join('-')}`;
      if (s.findings.some((f) => f.key === key)) return;
      const f: Finding = { id: uid('find'), estateId: est.id, key, agent: 'evidence', severity: 'warning', title: `Conflicting valuations for ${c.asset.name}`, detail: c.values.map((v) => `${v.title}: ${usd(v.cents)}`).join('; ') + `. The difference is ${usd(c.spreadCents)}.`,
        refs: [{ type: 'asset', id: c.asset.id, label: c.asset.name }, ...c.values.map((v) => ({ type: 'document' as const, id: v.docId, label: v.title, section: v.section }))],
        recommendation: 'Compare both sources and record which valuation the estate relies on.', link: `/assets?estate=${est.id}&record=${c.asset.id}`, status: 'open', runId: 'automation', at: now };
      s.findings.unshift(f);
      log('valuationConflict', key, est.id, `${c.asset.name} has ${c.values.length} different valuations`, `Finding created: ${f.title}`);
    });
    if (est.stage !== 'Completed') for (const t of s.tasks.filter((x) => x.estateId === est.id)) {
      if (on.unlockDependents && t.dependsOn.length && t.status !== 'done') {
        const waiting = t.dependsOn.filter((id) => s.tasks.some((x) => x.id === id && x.status !== 'done'));
        if (!waiting.length && t.status === 'blocked') { t.status = 'open'; log('unlockDependents', `unlock:${t.id}:${now}`, est.id, 'All prerequisites complete', `Unlocked: ${t.title}`); }
        else if (waiting.length && t.status !== 'blocked') t.status = 'blocked';
      }
      if (t.status === 'done') continue;
      const n = daysUntil(t.due);
      if (n < 0 && on.overdueCritical && t.priority !== 'critical') { t.priority = 'critical'; log('overdueCritical', `overdue:${t.id}:${t.due}`, est.id, `${t.title} is overdue`, 'Priority set to critical'); }
      if (n >= 0 && n <= s.settings.reminderDays && on.reminders) log('reminders', `remind:${t.id}:${t.due}:${s.settings.reminderDays}`, est.id, `${t.title} is due within ${s.settings.reminderDays} days`, 'Reminder raised');
    }
    const approval = s.approvals.find((a) => a.estateId === est.id);
    if (approval && approval.status !== 'Draft') {
      const changes = approvalChanges(s, approval), blockers = changes.length ? [] : approvalBlockers(s, est.id);
      if (changes.length || blockers.length) {
        const was = approval.status, total = totalsFor(s, est.id).distributableCents, list = changes.length ? changes : blockers.map((b) => b.message.replace(/\.$/, ''));
        const reason = `${list.slice(0, 3).join('. ')}${list.length > 3 ? `. ${list.length - 3} more changes` : ''}. ${total === approval.distributableCents ? 'The total did not change' : `Distributable moved from ${usd(approval.distributableCents)} to ${usd(total)}`}. Request a new review.`;
        endReview(approval, 'invalidated', who, reason, now, total);
        s.audit.unshift({ id: uid('evt'), at: now, role: s.role, actor: who.name, estateId: est.id, action: 'Approval invalidated', recordType: 'approval', recordId: est.id, record: 'Distribution approval', before: was, after: `Draft. ${reason}`, source: 'Rule: Recalculate and invalidate', outcome: 'invalidated' });
        log('recalculate', `invalidate:${est.id}:${now}`, est.id, 'Reviewed records changed', `Approval returned to Draft (was ${was})`);
      }
    }
    if (e.beneficiaries.length) {
      const b = approvalBlockers(s, est.id).find((x) => x.code === 'shares');
      if (b) log('invalidShares', `shares:${est.id}:${e.beneficiaries.map((x) => x.shareBps).join('-')}`, est.id, b.message, 'Distribution approval blocked');
    }
  }
  s.ruleLog = s.ruleLog.slice(0, 300);
  return s;
}
