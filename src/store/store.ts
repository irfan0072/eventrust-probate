import { create } from 'zustand';
import type { AppState, Asset, AuditEvent, Beneficiary, Doc, Draft, Estate, ExtractedField, Filing, KnowledgeArticle, MemoryFact, Message, Obligation, Role, ScenarioAdjustments, Settings, Task } from '@/domain/types';
import { FILING_STAGES } from '@/domain/types';
import { repository } from '@/data/repository';
import { buildSeed } from '@/data/seed';
import { runAutomations, RULES } from '@/domain/automation';
import { approvalBlockers, estateSlice, simulate, totalsFor } from '@/domain/finance';
import { approvalSnapshot, approveReview, endReview, requestReview, reviewRefusal, snapshotDigest } from '@/domain/approval';
import { can, demoPerson, PermissionError, ROLES, type Action } from '@/domain/permissions';
import { fmtDate, pct, uid, usd } from '@/domain/util';
import { checkMessage, runSpecialists } from '@/ai/agents';
import { answer, type Answer, type SessionTurn } from '@/ai/orchestrator';
import { schemas } from '@/domain/schemas';

export interface Toast { id: string; kind: 'success' | 'error' | 'info'; text: string }
export interface ChatTurn { id: string; estateId: string; question: string; answer: Answer }
type AuditInput = Pick<AuditEvent, 'action' | 'recordType' | 'recordId' | 'record'> & Partial<Pick<AuditEvent, 'before' | 'after' | 'source' | 'outcome' | 'estateId'>>;

interface Store {
  s: AppState; toasts: Toast[]; chat: ChatTurn[]; saved: boolean; walkthrough: number | null;
  toast(text: string, kind?: Toast['kind']): void; dismissToast(id: string): void; setWalkthrough(n: number | null): void;
  setRole(r: Role): void; setEstate(id: string): void;
  saveEstate(e: Partial<Estate> & Pick<Estate, 'decedent'>): string | null;
  saveAsset(a: Asset): boolean; deleteAsset(id: string): void; saveObligation(o: Obligation): boolean; deleteObligation(id: string): void;
  saveBeneficiary(b: Beneficiary): boolean; deleteBeneficiary(id: string): void;
  addDocument(d: Doc): string | null; reviewDocument(id: string): void; withdrawDocument(id: string): void; decideField(docId: string, fieldId: string, status: ExtractedField['status'], value?: string): void;
  applyField(docId: string, fieldId: string, target: string): void; linkDocument(docId: string, assetId: string): void; deleteDocument(id: string): void;
  saveTask(t: Task): boolean; toggleTask(id: string): void; advanceFiling(id: string, dir: 1 | -1, reference?: string): boolean; saveFiling(f: Filing): boolean;
  saveMessage(m: Message, quiet?: boolean): boolean; submitMessage(id: string): boolean; approveMessage(id: string): boolean; returnMessage(id: string): void; deleteMessage(id: string): void;
  saveScenario(estateId: string, name: string, adj: ScenarioAdjustments): string | null; deleteScenario(id: string): void; applyScenario(estateId: string, adj: ScenarioAdjustments): boolean;
  requestApproval(estateId: string, note: string): boolean; approveDistribution(estateId: string, note: string): boolean; returnApproval(estateId: string): void;
  runReview(estateId: string): string | null; decideFinding(id: string, status: 'accepted' | 'dismissed' | 'open'): void; ask(estateId: string, q: string): Promise<Answer>; clearChat(): void;
  saveMemory(m: Partial<MemoryFact> & Pick<MemoryFact, 'fact' | 'scope' | 'source'>): void; deleteMemory(id: string): void; saveKnowledge(k: Partial<KnowledgeArticle> & Pick<KnowledgeArticle, 'title' | 'text' | 'category'>): void; deleteKnowledge(id: string): void;
  saveDraft(d: Omit<Draft, 'createdAt' | 'updatedAt'>): void; deleteDraft(id: string): void; updateSettings(p: Partial<Settings>, what: string, before: string, after: string): void; logExport(what: string, estateId?: string): void; reset(): void;
}

export const useStore = create<Store>((set, get) => {
  const initial = repository.load();
  const now = () => new Date().toISOString();
  /** The only write path: permission check, mutation, audit event, automation rules, persistence. */
  const commit = (action: Action | null, mutate: (d: AppState) => AuditInput[] | void): boolean => {
    const cur = get().s;
    try {
      if (action && !can(cur.role, action)) throw new PermissionError(`The ${ROLES[cur.role].label} role cannot do this. Switch role to continue.`);
      const d = structuredClone(cur), events = mutate(d) ?? [];
      d.audit = [...events.map((e): AuditEvent => ({ id: uid('evt'), at: now(), role: cur.role, actor: ROLES[cur.role].person, estateId: d.estateId, before: '', after: '', source: 'User interface', outcome: 'success', ...e })), ...d.audit];
      const next = runAutomations(d);
      set({ s: next, saved: repository.save(next) });
      return true;
    } catch (err) {
      if (err instanceof PermissionError && action) {
        const ev: AuditEvent = { id: uid('evt'), at: now(), role: cur.role, actor: ROLES[cur.role].person, estateId: cur.estateId, action: 'Permission denied', recordType: 'permission', recordId: action, record: action, before: '', after: '', source: 'Permission check', outcome: 'blocked' };
        const next = { ...cur, audit: [ev, ...cur.audit] };
        set({ s: next, saved: repository.save(next) });
      }
      get().toast(err instanceof Error ? err.message : 'That change could not be saved.', 'error');
      return false;
    }
  };
  const upsert = <T extends { id: string }>(xs: T[], x: T) => { const i = xs.findIndex((y) => y.id === x.id); if (i < 0) { xs.push(x); return null; } const old = xs[i]; xs[i] = x; return old; };
  const need = <T,>(x: T | undefined, what: string): T => { if (!x) throw new Error(`${what} was not found.`); return x; };
  const check = (schema: { safeParse(v: unknown): { success: boolean; error?: { issues: { message: string }[] } } }, v: unknown) => { const r = schema.safeParse(v); if (!r.success) throw new Error(r.error!.issues[0].message); };
  const ok = (r: boolean, text: string) => { if (r) get().toast(text); return r; };

  return {
    s: initial, toasts: [], chat: [], saved: true, walkthrough: null,
    toast: (text, kind = 'success') => { const id = uid('t'); set((x) => ({ toasts: [...x.toasts.slice(-3), { id, kind, text }] })); setTimeout(() => get().dismissToast(id), kind === 'error' ? 7000 : 4000); },
    dismissToast: (id) => set((x) => ({ toasts: x.toasts.filter((t) => t.id !== id) })), setWalkthrough: (n) => set({ walkthrough: n }),
    setRole: (r) => { if (get().s.role !== r) commit(null, (d) => { const before = ROLES[d.role].label; d.role = r; return [{ action: 'Demo role changed', recordType: 'session', recordId: r, record: 'Role', before, after: ROLES[r].label }]; }); },
    setEstate: (id) => { const s = get().s; if (s.estateId !== id && s.estates.some((e) => e.id === id)) { const next = { ...s, estateId: id }; set({ s: next, saved: repository.save(next) }); } },

    saveEstate: (e) => {
      let id: string | null = null;
      const r = commit('case.edit', (d) => {
        check(schemas.estate, e);
        const old = d.estates.find((x) => x.id === e.id), t = now();
        if (old) { const before = `${old.stage}; ${old.executor}; ${old.jurisdiction}`; Object.assign(old, e, { name: `Estate of ${e.decedent}`, updatedAt: t }); id = old.id; return [{ estateId: old.id, action: 'Estate updated', recordType: 'estate', recordId: old.id, record: old.name, before, after: `${old.stage}; ${old.executor}; ${old.jurisdiction}` }]; }
        id = uid('estate');
        const nums = d.estates.map((x) => Number(x.caseId.split('-')[2])).filter(Number.isFinite), year = new Date().getFullYear();
        const rec: Estate = { dateOfDeath: '', jurisdiction: '', court: '', executor: '', attorney: 'Sarah Mitchell', stage: 'Intake', notes: '', ...e, id, caseId: `ET-${year}-${String(Math.max(0, ...nums) + 1).padStart(4, '0')}`, name: `Estate of ${e.decedent}`, createdAt: t, updatedAt: t };
        d.estates.unshift(rec); d.estateId = id;
        return [{ estateId: id, action: 'Estate created', recordType: 'estate', recordId: id, record: rec.name, after: rec.stage }];
      });
      return ok(r, 'Estate saved') ? id : null;
    },
    saveAsset: (a) => ok(commit('finance.edit', (d) => { check(schemas.asset, a); const old = upsert(d.assets, a); const f = (x: Asset) => `${usd(x.valueCents)}; ${x.inclusion}; ${x.verified ? 'verified' : 'unverified'}`; return [{ estateId: a.estateId, action: old ? 'Asset updated' : 'Asset created', recordType: 'asset', recordId: a.id, record: a.name, before: old ? f(old) : '', after: f(a) }]; }), 'Asset saved. Totals and allocations recalculated.'),
    deleteAsset: (id) => { ok(commit('finance.edit', (d) => { const a = need(d.assets.find((x) => x.id === id), 'The asset'); d.assets = d.assets.filter((x) => x.id !== id); d.documents.forEach((x) => { x.valuations = x.valuations.filter((v) => v.assetId !== id); }); return [{ estateId: a.estateId, action: 'Asset deleted', recordType: 'asset', recordId: id, record: a.name, before: usd(a.valueCents) }]; }), 'Asset deleted'); },
    saveObligation: (o) => ok(commit('finance.edit', (d) => { check(schemas.obligation, o); const old = upsert(d.obligations, o); const f = (x: Obligation) => `${usd(x.amountCents)}; ${x.kind}; ${x.status}; ${x.verified ? 'verified' : 'unverified'}`; return [{ estateId: o.estateId, action: old ? 'Obligation updated' : 'Obligation created', recordType: 'obligation', recordId: o.id, record: o.name, before: old ? f(old) : '', after: f(o) }]; }), 'Record saved. Totals and allocations recalculated.'),
    deleteObligation: (id) => { ok(commit('finance.edit', (d) => { const o = need(d.obligations.find((x) => x.id === id), 'The record'); d.obligations = d.obligations.filter((x) => x.id !== id); return [{ estateId: o.estateId, action: 'Obligation deleted', recordType: 'obligation', recordId: id, record: o.name, before: usd(o.amountCents) }]; }), 'Record deleted'); },
    saveBeneficiary: (b) => ok(commit('beneficiary.edit', (d) => { check(schemas.beneficiary, b); const old = upsert(d.beneficiaries, b); const f = (x: Beneficiary) => `${pct(x.shareBps)}; ${x.verified ? 'verified' : 'unverified'}; ${x.preference}`; return [{ estateId: b.estateId, action: old ? 'Beneficiary updated' : 'Beneficiary created', recordType: 'beneficiary', recordId: b.id, record: b.name, before: old ? f(old) : '', after: f(b) }]; }), 'Beneficiary saved'),
    deleteBeneficiary: (id) => { ok(commit('beneficiary.edit', (d) => { const b = need(d.beneficiaries.find((x) => x.id === id), 'The beneficiary'); d.beneficiaries = d.beneficiaries.filter((x) => x.id !== id); return [{ estateId: b.estateId, action: 'Beneficiary deleted', recordType: 'beneficiary', recordId: id, record: b.name, before: pct(b.shareBps) }]; }), 'Beneficiary deleted'); },

    addDocument: (doc) => ok(commit('document.upload', (d) => { const prev = d.documents.find((x) => x.id === doc.id), old = upsert(d.documents, { ...doc, version: prev && prev.status !== 'missing' ? Math.max(doc.version, prev.version + 1) : doc.version }); return [{ estateId: doc.estateId, action: old ? 'Document received' : 'Document added', recordType: 'document', recordId: doc.id, record: doc.title, before: old?.status ?? '', after: `${doc.status}; ${doc.fields.length} fields extracted`, source: 'Intake Agent (local extraction)' }]; }), 'Document added. Review the extracted fields.') ? doc.id : null,
    reviewDocument: (id) => { ok(commit('document.review', (d) => { const x = need(d.documents.find((y) => y.id === id), 'The document'), before = x.status; x.status = 'reviewed'; return [{ estateId: x.estateId, action: 'Document reviewed', recordType: 'document', recordId: id, record: x.title, before, after: 'reviewed' }]; }), 'Document marked as reviewed'); },
    withdrawDocument: (id) => { ok(commit('document.review', (d) => { const x = need(d.documents.find((y) => y.id === id), 'The document'), before = x.status; x.status = 'missing'; return [{ estateId: x.estateId, action: 'Document withdrawn', recordType: 'document', recordId: id, record: x.title, before, after: 'missing' }]; }), 'Document marked as missing'); },
    decideField: (docId, fieldId, status, value) => { commit('document.review', (d) => { const x = need(d.documents.find((y) => y.id === docId), 'The document'), f = need(x.fields.find((y) => y.id === fieldId), 'The field'), before = `${f.value} (${f.status})`; if (value != null) { f.value = value; if (f.type === 'money') { const c = Math.round(Number(value.replace(/[$,]/g, '')) * 100); if (!Number.isFinite(c) || c < 0) throw new Error('Enter a valid amount.'); f.cents = c; f.value = usd(c); } } f.status = status; return [{ estateId: x.estateId, action: `Extracted field ${status}`, recordType: 'document', recordId: docId, record: `${x.title}: ${f.label}`, before, after: `${f.value} (${status})`, source: 'Human review of extraction' }]; }); },
    applyField: (docId, fieldId, target) => { ok(commit('document.review', (d) => {
      const x = need(d.documents.find((y) => y.id === docId), 'The document'), f = need(x.fields.find((y) => y.id === fieldId), 'The field'), [kind, id] = target.split(':'), base = { estateId: x.estateId, source: `Confirmed from ${x.title}` };
      f.status = 'accepted';
      if (kind === 'valuation') { const a = need(d.assets.find((y) => y.id === id), 'The asset'); x.valuations = [...x.valuations.filter((v) => v.assetId !== id), { assetId: id, cents: f.cents!, section: f.section }]; if (!a.evidenceIds.includes(docId)) a.evidenceIds.push(docId); f.appliedTo = `Valuation evidence for ${a.name}`; return [{ ...base, action: 'Evidence linked', recordType: 'asset', recordId: id, record: a.name, after: `${f.value} from ${x.title}` }]; }
      if (kind === 'asset') { const nid = uid('asset'); d.assets.push({ id: nid, estateId: x.estateId, name: `Asset from ${x.title}`, category: 'Other', valueCents: f.cents!, liquid: false, inclusion: 'unresolved', verified: false, evidenceIds: [docId], account: '', note: f.evidence }); f.appliedTo = 'New asset (ownership unresolved)'; return [{ ...base, action: 'Asset created', recordType: 'asset', recordId: nid, record: `Asset from ${x.title}`, after: f.value }]; }
      if (kind === 'liability') { const nid = uid('obl'); d.obligations.push({ id: nid, estateId: x.estateId, name: `Claim from ${x.title}`, kind: 'liability', category: 'Creditor claim', amountCents: f.cents!, status: 'pending', verified: false, evidenceIds: [docId], creditor: '', note: f.evidence }); f.appliedTo = 'New pending liability'; return [{ ...base, action: 'Obligation created', recordType: 'obligation', recordId: nid, record: `Claim from ${x.title}`, after: f.value }]; }
      if (kind === 'beneficiary') { if (d.beneficiaries.some((b) => b.estateId === x.estateId && b.name === f.value)) throw new Error(`${f.value} is already recorded.`); const nid = uid('ben'); d.beneficiaries.push({ id: nid, estateId: x.estateId, name: f.value, relationship: f.label, shareBps: 0, email: '', preference: 'Email', verified: false, instructionDocId: docId, instruction: '' }); f.appliedTo = 'New beneficiary at 0%'; return [{ ...base, action: 'Beneficiary created', recordType: 'beneficiary', recordId: nid, record: f.value, after: '0%' }]; }
      if (kind === 'memory') { d.memory.unshift({ id: uid('mem'), scope: 'case', estateId: x.estateId, fact: `${f.label}: ${f.value}`, source: x.title, at: now(), approved: true }); f.appliedTo = 'Case memory'; return [{ ...base, action: 'Memory added', recordType: 'memory', recordId: docId, record: f.label, after: f.value }]; }
      throw new Error('Choose where to apply this field.');
    }), 'Field applied to the record'); },
    linkDocument: (docId, assetId) => { ok(commit('document.review', (d) => { const x = need(d.documents.find((y) => y.id === docId), 'The document'), a = need(d.assets.find((y) => y.id === assetId && y.estateId === x.estateId), 'The asset'); if (!a.evidenceIds.includes(docId)) a.evidenceIds.push(docId); return [{ estateId: x.estateId, action: 'Evidence linked', recordType: 'asset', recordId: assetId, record: a.name, after: x.title }]; }), 'Evidence linked'); },
    deleteDocument: (id) => { ok(commit('document.review', (d) => { const x = need(d.documents.find((y) => y.id === id), 'The document'); d.documents = d.documents.filter((y) => y.id !== id); [...d.assets, ...d.obligations, ...d.tasks].forEach((r) => { r.evidenceIds = r.evidenceIds.filter((e) => e !== id); }); return [{ estateId: x.estateId, action: 'Document deleted', recordType: 'document', recordId: id, record: x.title, before: x.status }]; }), 'Document deleted'); },

    saveTask: (t) => ok(commit('task.edit', (d) => { check(schemas.task, t); const old = upsert(d.tasks, t); return [{ estateId: t.estateId, action: old ? 'Task updated' : 'Task created', recordType: 'task', recordId: t.id, record: t.title, before: old ? `${old.status}; due ${fmtDate(old.due)}` : '', after: `${t.status}; due ${fmtDate(t.due)}` }]; }), 'Task saved'),
    toggleTask: (id) => { let msg = ''; if (commit('task.edit', (d) => { const t = need(d.tasks.find((x) => x.id === id), 'The task'), before = t.status; if (t.status === 'blocked') throw new Error('Complete the prerequisite tasks first.'); if (t.status === 'done') { t.status = 'open'; delete t.completedAt; msg = 'Task reopened'; } else { t.status = 'done'; t.completedAt = now(); msg = 'Task completed'; } return [{ estateId: t.estateId, action: msg, recordType: 'task', recordId: id, record: t.title, before, after: t.status }]; })) get().toast(msg); },
    saveFiling: (f) => ok(commit('task.edit', (d) => { check(schemas.filing, f); const old = upsert(d.filings, f); return [{ estateId: f.estateId, action: old ? 'Filing updated' : 'Filing created', recordType: 'filing', recordId: f.id, record: f.title, before: old ? FILING_STAGES[old.stage] : '', after: FILING_STAGES[f.stage] }]; }), 'Filing saved'),
    advanceFiling: (id, dir, reference = '') => ok(commit('task.edit', (d) => {
      const f = need(d.filings.find((x) => x.id === id), 'The filing'), before = FILING_STAGES[f.stage], n = f.stage + dir;
      if (n < 0 || n >= FILING_STAGES.length) throw new Error('The filing is already at that end of the process.');
      if (dir === 1 && n >= 3 && !reference.trim()) throw new Error('Enter the reference by hand. EverTrust does not submit to any court.');
      if (dir === 1 && n === 3) f.reference = reference.trim(); if (dir === 1 && n === 4) f.ackReference = reference.trim();
      if (dir === -1 && f.stage === 3) f.reference = ''; if (dir === -1 && f.stage === 4) f.ackReference = '';
      f.stage = n; f.history.push({ at: now(), note: `${FILING_STAGES[n]}${reference ? `: ${reference.trim()}` : ''}` });
      return [{ estateId: f.estateId, action: 'Filing stage changed', recordType: 'filing', recordId: id, record: f.title, before, after: `${FILING_STAGES[n]}${reference ? ` (${reference.trim()})` : ''}`, source: 'Manual entry' }];
    }), 'Filing stage recorded'),

    saveMessage: (m, quiet) => { const r = commit('message.draft', (d) => { check(schemas.message, m); const prev = d.messages.find((x) => x.id === m.id), changed = !prev || prev.body !== m.body || prev.subject !== m.subject || prev.beneficiaryId !== m.beneficiaryId, next: Message = { ...m, updatedAt: now(), ...(changed ? { status: 'draft' as const, approvedBy: undefined, approvedById: undefined, submittedById: undefined } : {}) }, old = upsert(d.messages, next); return [{ estateId: m.estateId, action: old ? 'Message edited' : 'Message drafted', recordType: 'message', recordId: m.id, record: `${m.subject} (${m.to})`, before: old?.status ?? '', after: next.status, source: m.origin }]; }); if (r && !quiet) get().toast('Draft saved'); return r; },
    submitMessage: (id) => ok(commit('message.draft', (d) => { const m = need(d.messages.find((x) => x.id === id), 'The message'), before = m.status; m.status = 'in review'; m.submittedById = demoPerson(d.role).id; m.updatedAt = now(); return [{ estateId: m.estateId, action: 'Message submitted for review', recordType: 'message', recordId: id, record: `${m.subject} (${m.to})`, before, after: m.status }]; }), 'Sent for human review'),
    approveMessage: (id) => ok(commit('message.approve', (d) => {
      const m = need(d.messages.find((x) => x.id === id), 'The message'), bad = checkMessage(d, m.estateId, m.beneficiaryId, m.body).filter((i) => i.blocking), before = m.status;
      if (bad.length) throw new Error(`Approval blocked. ${bad[0].message}`);
      if (m.submittedById === demoPerson(d.role).id) throw new Error('A different person must approve this message.');
      if (d.settings.policy.requireMessageReview && m.status !== 'in review') throw new Error('Submit the message for review first.');
      if (!d.settings.rules.simulatedOutbox) throw new Error('The simulated outbox rule is disabled by an administrator.');
      m.status = 'simulated outbox'; m.approvedBy = ROLES[d.role].person; m.approvedById = demoPerson(d.role).id; m.updatedAt = now();
      d.ruleLog.unshift({ id: uid('log'), key: `outbox:${id}:${m.updatedAt}`, ruleId: 'simulatedOutbox', estateId: m.estateId, trigger: `Message to ${m.to} approved`, action: RULES.simulatedOutbox.action, result: 'Placed in the simulated outbox. Nothing was sent.', at: now() });
      return [{ estateId: m.estateId, action: 'Message approved', recordType: 'message', recordId: id, record: `${m.subject} (${m.to})`, before, after: 'simulated outbox (nothing sent)' }];
    }), 'Approved. Placed in the simulated outbox. Nothing was sent.'),
    returnMessage: (id) => { ok(commit('message.draft', (d) => { const m = need(d.messages.find((x) => x.id === id), 'The message'), before = m.status; m.status = 'draft'; return [{ estateId: m.estateId, action: 'Message returned to draft', recordType: 'message', recordId: id, record: m.subject, before, after: 'draft' }]; }), 'Returned to draft'); },
    deleteMessage: (id) => { ok(commit('message.draft', (d) => { const m = need(d.messages.find((x) => x.id === id), 'The message'); d.messages = d.messages.filter((x) => x.id !== id); return [{ estateId: m.estateId, action: 'Message deleted', recordType: 'message', recordId: id, record: m.subject, before: m.status }]; }), 'Message deleted'); },

    saveScenario: (estateId, name, adj) => {
      const id = uid('scn');
      return ok(commit('scenario.run', (d) => { if (!name.trim()) throw new Error('Enter a scenario name.'); const e = estateSlice(d, estateId), sim = simulate(e, adj, estateId).totals.distributableCents, base = totalsFor(d, estateId).distributableCents; d.scenarios.unshift({ id, estateId, name: name.trim(), adjustments: adj, createdAt: now(), baselineDistributable: base, simulatedDistributable: sim, baselineDigest: snapshotDigest(approvalSnapshot(d, estateId)) }); return [{ estateId, action: 'Scenario saved', recordType: 'scenario', recordId: id, record: name.trim(), before: usd(base), after: `${usd(sim)} (simulation only)` }]; }), 'Scenario saved. Original records did not change.') ? id : null;
    },
    deleteScenario: (id) => { ok(commit('scenario.run', (d) => { const x = need(d.scenarios.find((y) => y.id === id), 'The scenario'); d.scenarios = d.scenarios.filter((y) => y.id !== id); return [{ estateId: x.estateId, action: 'Scenario deleted', recordType: 'scenario', recordId: id, record: x.name }]; }), 'Scenario deleted'); },
    applyScenario: (estateId, adj) => ok(commit('scenario.apply', (d) => {
      const before = totalsFor(d, estateId).distributableCents, ev: AuditInput[] = [];
      for (const a of d.assets.filter((x) => x.estateId === estateId && adj.assetValues[x.id] != null && adj.assetValues[x.id] !== x.valueCents)) { ev.push({ estateId, action: 'Asset updated', recordType: 'asset', recordId: a.id, record: a.name, before: usd(a.valueCents), after: usd(adj.assetValues[a.id]), source: 'Applied scenario' }); a.valueCents = adj.assetValues[a.id]; a.verified = false; }
      for (const b of d.beneficiaries.filter((x) => x.estateId === estateId && adj.shares[x.id] != null && adj.shares[x.id] !== x.shareBps)) { ev.push({ estateId, action: 'Beneficiary updated', recordType: 'beneficiary', recordId: b.id, record: b.name, before: pct(b.shareBps), after: pct(adj.shares[b.id]), source: 'Applied scenario' }); b.shareBps = adj.shares[b.id]; }
      const add = (kind: Obligation['kind'], name: string, amountCents: number) => { if (amountCents > 0) { const id = uid('obl'); d.obligations.push({ id, estateId, name, kind, category: 'Scenario', amountCents, status: 'pending', verified: false, evidenceIds: [], creditor: '', note: 'Added when a scenario was applied' }); ev.push({ estateId, action: 'Obligation created', recordType: 'obligation', recordId: id, record: name, after: usd(amountCents), source: 'Applied scenario' }); } };
      add('liability', 'Additional creditor claim', adj.extraClaimsCents); add('expense', 'Additional expenses and sale costs', adj.extraExpensesCents + adj.saleCostsCents); add('reserve', 'Additional reserve', adj.reserveDeltaCents);
      if (!ev.length) throw new Error('This scenario does not change any record.');
      return [{ estateId, action: 'Scenario applied', recordType: 'estate', recordId: estateId, record: 'Projected distributable estate', before: usd(before), after: usd(totalsFor(d, estateId).distributableCents), source: 'Confirmed by user' }, ...ev];
    }), 'Scenario applied to the estate records'),

    requestApproval: (estateId, note) => ok(commit('distribution.request', (d) => {
      const b = approvalBlockers(d, estateId); if (b.length) throw new Error(`Review cannot be requested. ${b[0].message}`);
      requestReview(d, estateId, demoPerson(d.role), note, now());
      return [{ estateId, action: 'Distribution review requested', recordType: 'approval', recordId: estateId, record: 'Distribution approval', before: 'Draft', after: 'Review requested' }];
    }), 'Review requested'),
    approveDistribution: (estateId, note) => ok(commit('distribution.approve', (d) => {
      const a = d.approvals.find((x) => x.estateId === estateId), who = demoPerson(d.role), refused = reviewRefusal(d, a, who), b = approvalBlockers(d, estateId);
      if (refused) throw new Error(refused); if (b.length) throw new Error(`Approval blocked. ${b[0].message}`);
      approveReview(a!, who, note, now());
      return [{ estateId, action: 'Distribution simulation approved', recordType: 'approval', recordId: estateId, record: 'Distribution approval', before: 'Review requested', after: `Approved simulation at ${usd(a!.distributableCents)}. No payment made.` }];
    }), 'Simulation approved. No payment was made.'),
    returnApproval: (estateId) => { ok(commit('distribution.return', (d) => { const a = need(d.approvals.find((x) => x.estateId === estateId), 'The review'), before = a.status, who = demoPerson(d.role); endReview(a, 'returned', who, `Returned to draft by ${who.name}.`, now(), a.distributableCents); return [{ estateId, action: 'Distribution returned to draft', recordType: 'approval', recordId: estateId, record: 'Distribution approval', before, after: 'Draft' }]; }), 'Returned to draft'); },

    runReview: (estateId) => {
      const id = uid('run'), t0 = performance.now(), at = now(), out = runSpecialists(get().s, estateId), known = new Map(get().s.findings.filter((f) => f.estateId === estateId).map((f) => [f.key, f]));
      const findings = out.findings.map((f) => ({ ...f, id: known.get(f.key)?.id ?? uid('find'), status: known.get(f.key)?.status ?? ('open' as const), runId: id, at }));
      const trace = [...out.trace, { agent: 'orchestrator' as const, name: 'Orchestrator', status: 'completed' as const, ms: performance.now() - t0, refs: [estateId], result: `Combined ${findings.length} evidence-linked findings` }];
      return ok(commit('agents.run', (d) => { d.findings = [...findings, ...d.findings.filter((f) => f.estateId !== estateId)]; d.runs = [{ id, estateId, at, request: 'Estate review', mode: 'Local Rules' as const, durationMs: performance.now() - t0, trace, findings: findings.length }, ...d.runs].slice(0, 60); return [{ estateId, action: 'Estate review run', recordType: 'agent run', recordId: id, record: 'Avery estate review', after: `${findings.length} findings`, source: 'Local Rules' }]; }), `Review complete: ${findings.length} findings`) ? id : null;
    },
    decideFinding: (id, status) => { commit('memory.edit', (d) => { const f = need(d.findings.find((x) => x.id === id), 'The finding'), before = f.status; f.status = status; if (status === 'accepted') d.memory.unshift({ id: uid('mem'), scope: 'case', estateId: f.estateId, fact: `Accepted finding: ${f.title}. ${f.detail}`, source: `Avery review, ${f.refs.map((r) => r.label).join('; ')}`, at: now(), approved: true }); return [{ estateId: f.estateId, action: `Finding ${status}`, recordType: 'finding', recordId: id, record: f.title, before, after: status, source: f.refs.map((r) => r.label).join('; ') }]; }); },
    ask: async (estateId, question) => {
      const s = get().s;
      if (!can(s.role, 'agents.run')) throw new Error('This role cannot query estate records.');
      const history: SessionTurn[] = get().chat.filter((c) => c.estateId === estateId).map((c) => ({ question: c.question, intent: c.answer.intent, beneficiaryId: c.answer.beneficiaryId, amountCents: c.answer.amountCents }));
      const t0 = performance.now(); let a = answer(s, estateId, question, history);
      if (!s.settings.localOnly && s.settings.externalConsent) { const { enhance } = await import('@/ai/provider'); a = await enhance(a, question, s, estateId); }
      const id = uid('run');
      commit('agents.run', (d) => { d.runs = [{ id, estateId, at: now(), request: question.slice(0, 160), mode: a.mode, durationMs: performance.now() - t0, trace: a.trace, findings: 0 }, ...d.runs].slice(0, 60); return [{ estateId, action: 'Avery question answered', recordType: 'agent run', recordId: id, record: question.slice(0, 120), after: a.confidence === 'insufficient' ? 'Insufficient evidence stated' : `${a.refs.length} citations`, source: a.mode }]; });
      set((x) => ({ chat: [...x.chat, { id, estateId, question, answer: a }] }));
      return a;
    },
    clearChat: () => set({ chat: [] }),

    saveMemory: (m) => { ok(commit('memory.edit', (d) => { if (!m.fact.trim()) throw new Error('Enter a fact.'); const old = d.memory.find((x) => x.id === m.id), before = old?.fact ?? ''; const rec: MemoryFact = { id: uid('mem'), at: now(), approved: true, ...old, ...m, fact: m.fact.trim() }; if (rec.scope === 'organization') delete rec.estateId; upsert(d.memory, rec); return [{ estateId: rec.estateId ?? 'organization', action: old ? 'Memory corrected' : 'Memory added', recordType: 'memory', recordId: rec.id, record: rec.source, before, after: rec.fact }]; }), 'Memory saved'); },
    deleteMemory: (id) => { ok(commit('memory.edit', (d) => { const m = need(d.memory.find((x) => x.id === id), 'The fact'); d.memory = d.memory.filter((x) => x.id !== id); return [{ estateId: m.estateId ?? 'organization', action: 'Memory cleared', recordType: 'memory', recordId: id, record: m.source, before: m.fact }]; }), 'Memory cleared'); },
    saveKnowledge: (k) => { ok(commit('admin.edit', (d) => { if (!k.title.trim() || !k.text.trim()) throw new Error('Enter a title and text.'); const old = d.knowledge.find((x) => x.id === k.id); const rec: KnowledgeArticle = { id: uid('kb'), ...old, ...k, version: (old?.version ?? 0) + 1, updatedAt: now() }; upsert(d.knowledge, rec); return [{ estateId: rec.estateId ?? 'organization', action: old ? 'Knowledge updated' : 'Knowledge added', recordType: 'knowledge', recordId: rec.id, record: rec.title, before: old ? `version ${old.version}` : '', after: `version ${rec.version}` }]; }), 'Knowledge saved'); },
    deleteKnowledge: (id) => { ok(commit('admin.edit', (d) => { const k = need(d.knowledge.find((x) => x.id === id), 'The article'); d.knowledge = d.knowledge.filter((x) => x.id !== id); return [{ estateId: k.estateId ?? 'organization', action: 'Knowledge deleted', recordType: 'knowledge', recordId: id, record: k.title }]; }), 'Article deleted'); },
    saveDraft: (x) => { ok(commit('message.draft', (d) => { const old = d.drafts.find((y) => y.id === x.id); upsert(d.drafts, { ...x, createdAt: old?.createdAt ?? now(), updatedAt: now() }); return [{ estateId: x.estateId, action: old ? 'Document draft updated' : 'Document draft saved', recordType: 'draft', recordId: x.id, record: x.title, after: 'Professional review required' }]; }), 'Draft saved'); },
    deleteDraft: (id) => { ok(commit('message.draft', (d) => { const x = need(d.drafts.find((y) => y.id === id), 'The draft'); d.drafts = d.drafts.filter((y) => y.id !== id); return [{ estateId: x.estateId, action: 'Document draft deleted', recordType: 'draft', recordId: id, record: x.title }]; }), 'Draft deleted'); },
    updateSettings: (p, what, before, after) => { ok(commit('admin.edit', (d) => { Object.assign(d.settings, p); return [{ estateId: 'organization', action: 'Policy changed', recordType: 'policy', recordId: Object.keys(p).join(), record: what, before, after }]; }), `${what} updated`); },
    logExport: (what, estateId) => { commit('data.export', () => [{ estateId: estateId ?? 'organization', action: 'Data exported', recordType: 'export', recordId: what, record: what, after: 'File created in this browser' }]); },
    reset: () => { const role = get().s.role; if (!can(role, 'data.reset')) { get().toast('Switch to the Administrator role to reset demo data.', 'error'); return; } repository.clear(); const s = { ...buildSeed(), role }; s.audit = [{ id: uid('evt'), at: now(), role, actor: ROLES[role].person, estateId: 'organization', action: 'Demo data reset', recordType: 'export', recordId: 'reset', record: 'All browser data', before: 'Earlier demo data', after: 'Fresh synthetic data', source: 'User interface', outcome: 'success' }, ...s.audit]; set({ s, chat: [], saved: repository.save(s) }); get().toast('Demo data reset'); },
  };
});
export const useApp = () => useStore((x) => x.s);
