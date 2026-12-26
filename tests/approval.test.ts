import { beforeEach, describe, expect, it } from 'vitest';
import { buildSeed } from '@/data/seed';
import { approvalBlockers } from '@/domain/finance';
import { runAutomations } from '@/domain/automation';
import type { AppState, Role } from '@/domain/types';
import { useStore } from '@/store/store';

const R = 'robert-alvarez', st = () => useStore.getState(), as = (r: Role) => st().setRole(r);
const approval = (s: AppState = st().s) => s.approvals.find((a) => a.estateId === R);
const approve = () => { as('executor'); expect(st().requestApproval(R, 'Ready')).toBe(true); as('attorney'); expect(st().approveDistribution(R, 'Checked')).toBe(true); expect(approval()!.status).toBe('Approved simulation'); };
/** Applies a raw record change, then the normal automation pass, as every write does. */
const after = (change: (s: AppState) => void) => { const s = structuredClone(st().s); change(s); return approval(runAutomations(s))!; };
const doc = (s: AppState, id = 'ra-bank') => s.documents.find((d) => d.id === id)!;

describe('approval stays tied to what was reviewed', () => {
  beforeEach(() => { useStore.setState({ s: buildSeed(), toasts: [], chat: [] }); });

  it('starts from an eligible fixture', () => expect(approvalBlockers(st().s, R)).toEqual([]));

  it.each<[string, (s: AppState) => void]>([
    ['a beneficiary name changes with the same ID and share', (s) => { s.beneficiaries.find((b) => b.id === 'ra-tomas')!.name = 'Someone Else'; }],
    ['a beneficiary relationship changes', (s) => { s.beneficiaries.find((b) => b.id === 'ra-tomas')!.relationship = 'Friend'; }],
    ['the instruction behind a share changes', (s) => { s.beneficiaries.find((b) => b.id === 'ra-tomas')!.instruction = 'Article IX'; }],
    ['a linked document goes missing', (s) => { doc(s).status = 'missing'; }],
    ['evidence is replaced and the count is equal', (s) => { s.assets.find((a) => a.id === 'ra-money')!.evidenceIds = ['ra-sale']; }],
    ['a document version changes', (s) => { doc(s).version += 1; }],
    ['document content changes', (s) => { doc(s).sections[0].text = 'The account held $1.00.'; }],
    ['a document review is withdrawn', (s) => { doc(s).status = 'received'; }],
    ['the instruction document goes missing', (s) => { doc(s, 'ra-will').status = 'missing'; }],
    ['an asset is no longer verified', (s) => { s.assets.find((a) => a.id === 'ra-money')!.verified = false; }],
    ['an asset is renamed', (s) => { s.assets.find((a) => a.id === 'ra-money')!.name = 'Other account'; }],
    ['an obligation changes', (s) => { s.obligations.find((o) => o.id === 'ra-card')!.amountCents += 1; }],
    ['obligation evidence changes', (s) => { s.obligations.find((o) => o.id === 'ra-card')!.evidenceIds = ['ra-bank']; }],
    ['the approval policy changes', (s) => { s.settings.policy.requireEvidence = false; }],
  ])('invalidates when %s', (_name, change) => {
    approve();
    const a = after(change);
    expect(a.status).toBe('Draft'); expect(a.invalidatedReason).toBeTruthy(); expect(a.approvedBy).toBeUndefined();
  });

  it('invalidates a pending request as well as an approval', () => {
    as('executor'); st().requestApproval(R, '');
    expect(after((s) => { doc(s).status = 'missing'; }).status).toBe('Draft');
  });
  it.each<[string, (s: AppState) => void]>([
    ['nothing changes', () => undefined],
    ['record order changes', (s) => { s.assets.reverse(); s.beneficiaries.reverse(); s.documents.reverse(); }],
    ['an unrelated estate changes', (s) => { s.assets.find((a) => a.id === 'ew-vehicle')!.valueCents += 100; }],
    ['a contact preference changes', (s) => { s.beneficiaries.find((b) => b.id === 'ra-tomas')!.preference = 'Post'; }],
  ])('keeps the approval when %s', (_name, change) => { approve(); expect(after(change).status).toBe('Approved simulation'); });

  it('records why, when and by whom, and keeps the history', () => {
    approve(); as('executor');
    const b = st().s.beneficiaries.find((x) => x.id === 'ra-tomas')!; st().saveBeneficiary({ ...b, name: 'Tomas Alvarez Ruiz' });
    const a = approval()!, last = a.history!.at(-1)!;
    expect(a.status).toBe('Draft'); expect(a.invalidatedReason).toMatch(/Tomas Alvarez/);
    expect(a.history!.map((h) => h.event)).toEqual(['requested', 'approved', 'invalidated']);
    expect(last.actor).toBe('Daniel Whitmore'); expect(Date.parse(last.at)).not.toBeNaN(); expect(last.reason).toMatch(/name/i);
    const ev = st().s.audit.find((x) => x.action === 'Approval invalidated')!; expect(ev.after).toMatch(/Tomas/);
    st().requestApproval(R, 'Again'); expect(approval()!.history!.map((h) => h.event)).toEqual(['requested', 'approved', 'invalidated', 'requested']);
  });
});

describe('two different people', () => {
  beforeEach(() => { useStore.setState({ s: buildSeed(), toasts: [], chat: [] }); });
  it('does not let the attorney request and approve', () => {
    as('attorney'); st().requestApproval(R, ''); st().approveDistribution(R, '');
    expect(approval()?.status).not.toBe('Approved simulation');
  });
  it('blocks the requester after a role change, because identity decides', () => {
    as('executor'); st().requestApproval(R, '');
    const s = structuredClone(st().s); approval(s)!.requestedById = 'demo-sarah-mitchell'; useStore.setState({ s });
    as('attorney'); expect(st().approveDistribution(R, '')).toBe(false); expect(approval()!.status).toBe('Review requested');
  });
  it('keeps the executor out of approval', () => { as('executor'); st().requestApproval(R, ''); expect(st().approveDistribution(R, '')).toBe(false); });
  it('allows the guided executor-then-attorney journey', () => { approve(); const a = approval()!; expect(a.requestedById).not.toBe(a.approvedById); });
  it('does not approve when a blocker appears after the request', () => {
    as('executor'); st().requestApproval(R, '');
    const s = structuredClone(st().s); doc(s).status = 'missing'; useStore.setState({ s });
    as('attorney'); expect(st().approveDistribution(R, '')).toBe(false); expect(approval()!.status).not.toBe('Approved simulation');
  });
  it('does not approve figures that changed after the request', () => {
    as('executor'); st().requestApproval(R, '');
    const s = structuredClone(st().s); s.assets.find((a) => a.id === 'ra-money')!.valueCents += 100; useStore.setState({ s });
    as('attorney'); expect(st().approveDistribution(R, '')).toBe(false);
  });
});

describe('message review', () => {
  beforeEach(() => { useStore.setState({ s: buildSeed(), toasts: [], chat: [] }); });
  const m = () => st().s.messages.find((x) => x.id === 'ew-m1')! ?? st().s.messages.find((x) => x.status === 'in review')!;
  it('needs the attorney, not the person who drafts', () => { as('executor'); const id = m().id; expect(st().approveMessage(id)).toBe(false); });
  it('returns an approved message to draft when its text changes', () => {
    as('attorney'); const id = st().s.messages.find((x) => x.status === 'in review')!.id; expect(st().approveMessage(id)).toBe(true);
    as('executor'); const x = st().s.messages.find((y) => y.id === id)!; st().saveMessage({ ...x, body: `${x.body}\nChanged.` });
    expect(st().s.messages.find((y) => y.id === id)!.status).toBe('draft');
  });
});
