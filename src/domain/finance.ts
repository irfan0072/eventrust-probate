import type { AppState, Asset, Beneficiary, Bps, Cents, Obligation, ScenarioAdjustments } from './types';

export interface Allocation { beneficiaryId: string; name: string; shareBps: Bps; cents: Cents }
export interface Totals {
  grossCents: Cents; excludedCents: Cents; unresolvedCents: Cents; liabilitiesCents: Cents; expensesCents: Cents; reservesCents: Cents;
  /** Signed result. Negative means insolvent. */
  netCents: Cents; distributableCents: Cents; insolvent: boolean; liquidCents: Cents; cashNeedCents: Cents; liquidAfterObligationsCents: Cents;
  shareTotalBps: Bps; sharesValid: boolean; allocations: Allocation[]; pendingCents: Cents;
}

/**
 * Largest-remainder allocation. Floors each share, then hands remaining cents to the largest remainders
 * (ties broken by input order), so allocations always reconcile exactly when shares total 100%.
 */
export function allocate(total: Cents, shares: { id: string; bps: Bps }[]): Record<string, Cents> {
  const pool = Math.max(0, total);
  const totalBps = shares.reduce((s, x) => s + x.bps, 0);
  const rows = shares.map((s, i) => {
    const exact = BigInt(pool) * BigInt(s.bps);
    return { id: s.id, i, floor: Number(exact / 10000n), rem: Number(exact % 10000n) };
  });
  const target = Number((BigInt(pool) * BigInt(Math.min(totalBps, 10000))) / 10000n);
  let left = Math.max(0, target - rows.reduce((s, r) => s + r.floor, 0));
  for (const r of [...rows].sort((a, b) => b.rem - a.rem || a.i - b.i)) {
    if (left <= 0) break;
    r.floor += 1; left -= 1;
  }
  return Object.fromEntries(rows.map((r) => [r.id, r.floor]));
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function computeTotals(assets: Asset[], obligations: Obligation[], beneficiaries: Beneficiary[]): Totals {
  const by = (i: Asset['inclusion']) => sum(assets.filter((a) => a.inclusion === i).map((a) => a.valueCents));
  // Pending and disputed obligations count in full (conservative). Settled liabilities were already paid from estate funds.
  const live = obligations.filter((o) => o.status !== 'settled');
  const kind = (k: Obligation['kind']) => sum(live.filter((o) => o.kind === k).map((o) => o.amountCents));
  const gross = by('included'), liabilities = kind('liability'), expenses = kind('expense'), reserves = kind('reserve');
  const net = gross - liabilities - expenses - reserves;
  const distributable = Math.max(0, net);
  const liquid = sum(assets.filter((a) => a.inclusion === 'included' && a.liquid).map((a) => a.valueCents));
  const cashNeed = liabilities + expenses + reserves;
  const alloc = allocate(distributable, beneficiaries.map((b) => ({ id: b.id, bps: b.shareBps })));
  const shareTotal = sum(beneficiaries.map((b) => b.shareBps));
  return {
    grossCents: gross, excludedCents: by('excluded'), unresolvedCents: by('unresolved'), liabilitiesCents: liabilities, expensesCents: expenses,
    reservesCents: reserves, netCents: net, distributableCents: distributable, insolvent: net < 0, liquidCents: liquid, cashNeedCents: cashNeed,
    liquidAfterObligationsCents: liquid - cashNeed, shareTotalBps: shareTotal, sharesValid: shareTotal === 10000,
    allocations: beneficiaries.map((b) => ({ beneficiaryId: b.id, name: b.name, shareBps: b.shareBps, cents: alloc[b.id] ?? 0 })),
    pendingCents: sum(live.filter((o) => o.status !== 'confirmed').map((o) => o.amountCents)),
  };
}

export const estateSlice = (s: AppState, estateId: string) => ({
  estate: s.estates.find((e) => e.id === estateId),
  assets: s.assets.filter((x) => x.estateId === estateId),
  obligations: s.obligations.filter((x) => x.estateId === estateId),
  beneficiaries: s.beneficiaries.filter((x) => x.estateId === estateId),
  documents: s.documents.filter((x) => x.estateId === estateId),
  tasks: s.tasks.filter((x) => x.estateId === estateId),
  filings: s.filings.filter((x) => x.estateId === estateId),
  messages: s.messages.filter((x) => x.estateId === estateId),
  scenarios: s.scenarios.filter((x) => x.estateId === estateId),
  findings: s.findings.filter((x) => x.estateId === estateId),
  approval: s.approvals.find((x) => x.estateId === estateId),
});
export type Slice = ReturnType<typeof estateSlice>;

export const totalsFor = (s: AppState, estateId: string) => {
  const e = estateSlice(s, estateId);
  return computeTotals(e.assets, e.obligations, e.beneficiaries);
};

export const emptyAdjustments = (): ScenarioAdjustments => ({ assetValues: {}, saleCostsCents: 0, extraClaimsCents: 0, extraExpensesCents: 0, reserveDeltaCents: 0, shares: {} });

/** Pure projection. Copies every record, so the source estate is never mutated. */
export function simulate(slice: Pick<Slice, 'assets' | 'obligations' | 'beneficiaries'>, adj: ScenarioAdjustments, estateId = '') {
  const assets = slice.assets.map((a) => ({ ...a, valueCents: adj.assetValues[a.id] ?? a.valueCents }));
  const extra = (id: string, kind: Obligation['kind'], name: string, amountCents: Cents): Obligation[] =>
    amountCents ? [{ id, estateId, name, kind, category: 'Scenario', amountCents, status: 'pending', verified: false, evidenceIds: [], creditor: '', note: 'Scenario adjustment' }] : [];
  const obligations = [
    ...slice.obligations.map((o) => ({ ...o })),
    ...extra('sim-claim', 'liability', 'Additional creditor claims', adj.extraClaimsCents),
    ...extra('sim-expense', 'expense', 'Additional expenses', adj.extraExpensesCents + adj.saleCostsCents),
    ...extra('sim-reserve', 'reserve', 'Reserve change', adj.reserveDeltaCents),
  ];
  const beneficiaries = slice.beneficiaries.map((b) => ({ ...b, shareBps: adj.shares[b.id] ?? b.shareBps }));
  return { assets, obligations, beneficiaries, totals: computeTotals(assets, obligations, beneficiaries) };
}

/** Identifies the exact financial inputs an approval was granted for. */
export function fingerprint(slice: Pick<Slice, 'assets' | 'obligations' | 'beneficiaries'>): string {
  const src = JSON.stringify([
    slice.assets.map((a) => [a.id, a.valueCents, a.inclusion, a.verified, a.evidenceIds.length]),
    slice.obligations.map((o) => [o.id, o.kind, o.amountCents, o.status, o.verified]),
    slice.beneficiaries.map((b) => [b.id, b.shareBps, b.verified]),
  ]);
  let h = 2166136261;
  for (let i = 0; i < src.length; i++) { h ^= src.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16);
}

export function findDuplicates(assets: Asset[]): [Asset, Asset][] {
  const out: [Asset, Asset][] = [];
  const live = assets.filter((a) => a.inclusion !== 'excluded');
  live.forEach((a, i) => live.slice(i + 1).forEach((b) => {
    const sameAccount = a.account && a.account === b.account;
    const sameRecord = a.name.trim().toLowerCase() === b.name.trim().toLowerCase() && a.valueCents === b.valueCents;
    if (sameAccount || sameRecord) out.push([a, b]);
  }));
  return out;
}

export interface Blocker { code: string; message: string; link: string }
/** Every reason a distribution cannot be approved right now. An empty list means approvable. */
export function approvalBlockers(s: AppState, estateId: string): Blocker[] {
  const e = estateSlice(s, estateId), t = computeTotals(e.assets, e.obligations, e.beneficiaries), p = s.settings.policy, out: Blocker[] = [];
  const add = (code: string, message: string, path: string) => out.push({ code, message, link: `${path}?estate=${estateId}` });
  if (t.insolvent) add('insolvent', `Obligations exceed included assets by ${(-t.netCents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })}.`, '/assets');
  if (!e.beneficiaries.length) add('no-beneficiaries', 'No beneficiaries are recorded.', '/beneficiaries');
  else if (!t.sharesValid) add('shares', `Beneficiary percentages total ${(t.shareTotalBps / 100).toFixed(2)}%. They must total exactly 100%.`, '/beneficiaries');
  findDuplicates(e.assets).forEach(([a, b]) => add('duplicate', `"${a.name}" and "${b.name}" look like duplicate records.`, '/assets'));
  e.assets.filter((a) => a.inclusion === 'unresolved').forEach((a) => add('ownership', `Ownership of "${a.name}" is unresolved.`, '/assets'));
  if (p.requireEvidence) {
    const have = new Set(e.documents.filter((d) => d.status !== 'missing').map((d) => d.id));
    e.assets.filter((a) => a.inclusion === 'included' && !a.evidenceIds.some((id) => have.has(id))).forEach((a) => add('evidence', `"${a.name}" has no supporting evidence on file.`, '/assets'));
  }
  if (p.requireObligationVerification) e.obligations.filter((o) => o.kind === 'liability' && !o.verified).forEach((o) => add('obligation', `"${o.name}" has not been verified.`, '/assets'));
  if (p.requireBeneficiaryVerification) e.beneficiaries.filter((b) => !b.verified).forEach((b) => add('beneficiary', `${b.name}'s identity is not verified.`, '/beneficiaries'));
  return out;
}

export const liquidityWarnings = (t: Totals): string[] => {
  const f = (c: number) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const w: string[] = [];
  if (t.insolvent) w.push(`Projected deficit of ${f(-t.netCents)}. No distribution is possible.`);
  if (t.liquidAfterObligationsCents < 0) w.push(`Liquid funds fall ${f(-t.liquidAfterObligationsCents)} short of obligations, expenses and reserves.`);
  const cash = Math.max(0, t.liquidAfterObligationsCents);
  if (!t.insolvent && cash < t.distributableCents) w.push(`Liquid funds cover ${f(cash)} of the ${f(t.distributableCents)} projection. The remaining ${f(t.distributableCents - cash)} depends on a sale or an in-kind transfer.`);
  if (t.unresolvedCents) w.push(`${f(t.unresolvedCents)} has unresolved ownership and is not in the projection.`);
  if (t.pendingCents) w.push(`${f(t.pendingCents)} of pending or disputed obligations is deducted in full.`);
  return w;
};
