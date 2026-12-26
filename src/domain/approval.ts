import type { AppState, Approval, ApprovalEvent, ApprovalSnapshot, Doc, SnapshotRecord } from './types';
import { estateSlice, totalsFor } from './finance';
import { usd } from './util';

/** Raise this when the shape or meaning of a snapshot changes. Older snapshots then need a new review. */
export const SNAPSHOT_VERSION = 2;

/** 53-bit string hash (cyrb53). It shortens content for comparison and is not a security control. */
export function contentHash(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${text.length}-${(4294967296 * (2097151 & b) + (a >>> 0)).toString(16)}`;
}
export const docContentHash = (d: Doc) => d.contentHash ?? contentHash(JSON.stringify([d.title, d.category, d.date, d.source, d.sections.map((x) => [x.heading, x.text]), [...d.valuations].sort((x, y) => x.assetId.localeCompare(y.assetId)).map((v) => [v.assetId, v.cents])]));

/**
 * Everything a reviewer relied on, in a canonical form: records sorted by key, evidence listed by document,
 * and the state of each document. Two snapshots are equal only when nothing material changed.
 */
export function approvalSnapshot(s: AppState, estateId: string): ApprovalSnapshot {
  const e = estateSlice(s, estateId), p = s.settings.policy, rows: [string, SnapshotRecord][] = [], cited = new Set<string>();
  const cite = (ids: string[]) => { ids.forEach((id) => id && cited.add(id)); return [...new Set(ids)].sort().join(','); };
  e.assets.forEach((a) => rows.push([`asset:${a.id}`, { label: a.name, name: a.name, category: a.category, value: a.valueCents, liquid: a.liquid, ownership: a.inclusion, verification: a.verified, account: a.account, evidence: cite(a.evidenceIds) }]));
  e.obligations.forEach((o) => rows.push([`obligation:${o.id}`, { label: o.name, name: o.name, type: o.kind, amount: o.amountCents, status: o.status, verification: o.verified, creditor: o.creditor, evidence: cite(o.evidenceIds) }]));
  e.beneficiaries.forEach((b) => rows.push([`beneficiary:${b.id}`, { label: b.name, name: b.name, relationship: b.relationship, share: b.shareBps, email: b.email, verification: b.verified, instruction: b.instruction, evidence: cite([b.instructionDocId]) }]));
  cited.forEach((id) => { const d = e.documents.find((x) => x.id === id); rows.push([`document:${id}`, d ? { label: d.title, status: d.status, version: d.version, content: docContentHash(d) } : { label: 'Linked document', status: 'deleted' }]); });
  return { v: SNAPSHOT_VERSION, policy: { requireEvidence: p.requireEvidence, requireBeneficiaryVerification: p.requireBeneficiaryVerification, requireObligationVerification: p.requireObligationVerification, version: p.version ?? 1 }, records: Object.fromEntries(rows.sort(([a], [b]) => (a < b ? -1 : 1))) };
}
export const snapshotDigest = (x: ApprovalSnapshot) => contentHash(JSON.stringify(x));

/** Plain-language list of what differs. Empty means the approval still describes the current records. */
export function snapshotChanges(old: ApprovalSnapshot | undefined, now: ApprovalSnapshot): string[] {
  if (!old || old.v !== now.v) return ['The review rules changed'];
  const out: string[] = [], show = (field: string, v: unknown) => (field === 'value' || field === 'amount' ? usd(Number(v)) : field === 'share' ? `${Number(v) / 100}%` : null);
  for (const k of Object.keys(now.policy) as (keyof ApprovalSnapshot['policy'])[]) if (old.policy[k] !== now.policy[k]) out.push('The approval policy changed');
  for (const key of [...new Set([...Object.keys(old.records), ...Object.keys(now.records)])].sort()) {
    const a = old.records[key], b = now.records[key], kind = key.split(':')[0];
    if (!a || !b) { if (kind !== 'document') out.push(`${(a ?? b).label} was ${a ? 'removed' : 'added'}`); continue; }
    for (const f of Object.keys({ ...a, ...b })) if (f !== 'label' && a[f] !== b[f]) { const x = show(f, a[f]), y = show(f, b[f]); out.push(x && y ? `${b.label}: ${f} changed from ${x} to ${y}` : f === 'status' || f === 'name' ? `${a.label}: ${f} changed to ${b[f]}` : `${b.label}: ${f} changed`); }
  }
  return [...new Set(out)];
}
export const approvalChanges = (s: AppState, a: Approval) => snapshotChanges(a.snapshot, approvalSnapshot(s, a.estateId));

export interface Person { id: string; name: string }
export const addHistory = (a: Approval, event: ApprovalEvent['event'], who: Person, at: string, reason = '', cents = a.distributableCents) => { a.history = [...(a.history ?? []), { event, at, actor: who.name, actorId: who.id, reason, distributableCents: cents }]; };

/** Starts a review of the current records. Earlier decisions stay in the history. */
export function requestReview(s: AppState, estateId: string, who: Person, note: string, at: string): Approval {
  const old = s.approvals.find((x) => x.estateId === estateId), cents = totalsFor(s, estateId).distributableCents, snapshot = approvalSnapshot(s, estateId);
  const a: Approval = { estateId, status: 'Review requested', snapshot, fingerprint: snapshotDigest(snapshot), distributableCents: cents, requestedBy: who.name, requestedById: who.id, requestedAt: at, note, history: old?.history ?? [] };
  addHistory(a, 'requested', who, at, note);
  s.approvals = [...s.approvals.filter((x) => x.estateId !== estateId), a];
  return a;
}
/** Returns why this person cannot approve now, or null. The caller must also check permission and blockers. */
export function reviewRefusal(s: AppState, a: Approval | undefined, who: Person): string | null {
  if (!a || a.status !== 'Review requested') return 'There is no review request to approve.';
  if (!a.requestedById || a.requestedById === who.id) return 'A different person must approve. You requested this review.';
  const c = approvalChanges(s, a);
  return c.length ? `Records changed after the request. ${c[0]}. Request a new review.` : null;
}
export function approveReview(a: Approval, who: Person, note: string, at: string) { Object.assign(a, { status: 'Approved simulation', approvedBy: who.name, approvedById: who.id, approvedAt: at, note, invalidatedReason: undefined }); addHistory(a, 'approved', who, at, note); }
export function endReview(a: Approval, event: 'invalidated' | 'returned', who: Person, reason: string, at: string, cents: number) {
  addHistory(a, event, who, at, reason, cents);
  Object.assign(a, { status: 'Draft', invalidatedReason: reason, approvedBy: undefined, approvedById: undefined, approvedAt: undefined });
}
