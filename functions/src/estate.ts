import type { AppState, Approval, Asset, Beneficiary, Doc, Estate, Filing, Finding, Obligation, Scenario, Settings, Task, Tone } from '@/domain/types';
import { runAutomations } from '@/domain/automation';
import { withClock, zonedNow } from '@/domain/util';
import type { Person } from '@/domain/approval';
import type { Tx, Db } from './db';
import type { AuditInput } from './audit';

export interface Org {
  name: string; timeZone: string; policy: Settings['policy'] & { version: number }; reminderDays: number; retentionDays: number;
  /** External model use needs both flags. `aiApproval` records who accepted the processing policy and when. */
  externalAi: boolean; aiApproval: { by: string; at: string; policy: string } | null; v: number; createdAt: string;
}
export type PEstate = Estate & { rev: number; counselNotes: string; legalHold: { on: boolean; reason: string; by: string; at: string } | null; closedAt: string | null };
export interface PMessage {
  id: string; estateId: string; beneficiaryId: string; to: string; subject: string; body: string; tone: Tone;
  /** Nothing leaves the system. "released" means visible to that beneficiary after sign-in. */
  status: 'draft' | 'in review' | 'approved' | 'released'; createdAt: string; updatedAt: string; authorId: string; submittedById?: string; approvedById?: string; approvedBy?: string; approvedDigest?: string;
}
export interface Release {
  id: string; estateId: string; beneficiaryId: string; kind: 'message' | 'statement'; title: string; body: string; at: string; by: string;
  status: 'current' | 'withdrawn'; cents?: number; shareBps?: number; approvalFingerprint?: string;
}
export type FileInfo = { state: 'quarantined' | 'clean' | 'rejected'; name: string; type: string; size: number; sha256: string; path: string };
export type PDoc = Doc & { file?: FileInfo; reviewedById?: string; history?: { version: number; at: string; by: string; sha: string; status: string }[] };
export interface Work { org: Org; estate: PEstate; state: AppState; messages: PMessage[]; releases: Release[]; ruleKeys: string[] }

const LISTS = ['assets', 'obligations', 'beneficiaries', 'documents', 'tasks', 'filings', 'scenarios', 'findings', 'approvals'] as const;
export const estatePath = (org: string, id: string) => `orgs/${org}/estates/${id}`;
export const COLLECTIONS = [...LISTS, 'messages', 'releases', 'meta', 'assistant'];
/** Rule keys that carry a timestamp are log entries, not duplicate guards. */
const guards = (k: string) => !/^(unlock|invalidate):/.test(k);

export async function loadEstate(t: Pick<Tx | Db, 'get' | 'list'>, orgId: string, id: string): Promise<Work | null> {
  const base = estatePath(orgId, id), [org, estate] = await Promise.all([t.get<Org>(`orgs/${orgId}`), t.get<PEstate>(base)]);
  if (!org || !estate) return null;
  const [lists, messages, releases, meta] = await Promise.all([Promise.all(LISTS.map((c) => t.list(`${base}/${c}`))), t.list<PMessage>(`${base}/messages`), t.list<Release>(`${base}/releases`), t.get<{ keys: string[] }>(`${base}/meta/rules`)]);
  const [assets, obligations, beneficiaries, documents, tasks, filings, scenarios, findings, approvals] = lists as unknown as [Asset[], Obligation[], Beneficiary[], PDoc[], Task[], Filing[], Scenario[], Finding[], Approval[]];
  const keys = meta?.keys ?? [], rule = () => true;
  const settings: Settings = {
    reminderDays: org.reminderDays, policy: org.policy, retentionDays: org.retentionDays, localOnly: !org.externalAi, externalConsent: org.externalAi, organization: org.name,
    rules: { intakeChecklist: rule(), missingEvidence: rule(), reminders: rule(), overdueCritical: rule(), valuationConflict: rule(), recalculate: rule(), invalidShares: rule(), unlockDependents: rule(), simulatedOutbox: rule() },
    agents: { intake: true, evidence: true, timeline: true, financial: true, communication: true, governance: true },
  };
  const state: AppState = {
    version: 1, seededAt: '', role: 'attorney', estateId: id, estates: [estate], assets, obligations, beneficiaries, documents, tasks, filings, scenarios, approvals, findings, runs: [], memory: [], knowledge: [], drafts: [], audit: [], settings,
    messages: messages.map(({ status, ...m }) => ({ ...m, origin: 'Workspace', status: status === 'approved' || status === 'released' ? 'simulated outbox' as const : status })),
    ruleLog: keys.map((key) => ({ id: key, key, ruleId: 'reminders' as const, estateId: id, trigger: '', action: '', result: '', at: '' })),
  };
  return { org, estate, state, messages, releases, ruleKeys: keys };
}

/** Runs the shared rules with the organization's calendar day, then withdraws statements that no longer match an approval. */
export function settle(w: Work, who: Person, audit: AuditInput[], base: Pick<AuditInput, 'org' | 'correlationId'>, at: Date) {
  w.state = withClock(zonedNow(w.org.timeZone, at), () => runAutomations({ ...w.state, estates: [w.estate], audit: [] }, who));
  for (const a of w.state.audit) audit.push({ ...base, actorId: who.id, actor: who.name, estateId: w.estate.id, action: a.action, recordType: a.recordType, recordId: a.recordId, result: 'invalidated', detail: a.after });
  const ok = w.state.approvals.find((a) => a.estateId === w.estate.id && a.status === 'Approved simulation');
  for (const r of w.releases) if (r.kind === 'statement' && r.status === 'current' && r.approvalFingerprint !== ok?.fingerprint) r.status = 'withdrawn';
  for (const l of w.state.ruleLog) if (guards(l.key) && !w.ruleKeys.includes(l.key)) w.ruleKeys = [...w.ruleKeys, l.key];
}

/** Writes only what changed, inside the caller's transaction, and raises the estate revision. */
export function saveEstate(t: Tx, orgId: string, before: Work, w: Work) {
  const base = estatePath(orgId, w.estate.id), key = (x: object) => ('id' in x ? (x as { id: string }).id : 'current');
  const diff = (name: string, a: object[], b: object[]) => {
    const old = new Map(a.map((x) => [key(x), JSON.stringify(x)])), now = new Map(b.map((x) => [key(x), x]));
    now.forEach((x, id) => { if (old.get(id) !== JSON.stringify(x)) t.set(`${base}/${name}/${id}`, x); });
    old.forEach((_, id) => { if (!now.has(id)) t.del(`${base}/${name}/${id}`); });
  };
  const strip = (l: Approval[]) => l.map((a) => { const { id: _, ...x } = a as Approval & { id?: string }; return x; });
  for (const c of LISTS) c === 'approvals' ? diff(c, strip(before.state.approvals), strip(w.state.approvals)) : diff(c, before.state[c], w.state[c]);
  diff('messages', before.messages, w.messages); diff('releases', before.releases, w.releases);
  if (before.ruleKeys.length !== w.ruleKeys.length) t.set(`${base}/meta/rules`, { keys: w.ruleKeys });
  w.estate = { ...w.estate, rev: before.estate.rev + 1 };
  t.set(base, w.estate);
}
