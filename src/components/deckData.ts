import { emptyAdjustments, estateSlice, simulate, totalsFor } from '@/domain/finance';
import { readiness, valuationConflicts } from '@/domain/readiness';
import type { AppState } from '@/domain/types';

/** Live figures for both decks. Uses the flagship estate, or the selected estate if the flagship is absent. */
export function deckData(s: AppState) {
  const est = s.estates.find((e) => e.id === 'eleanor-whitmore') ?? s.estates.find((e) => e.id === s.estateId) ?? s.estates[0], e = estateSlice(s, est.id), t = totalsFor(s, est.id);
  const prop = e.assets.filter((a) => a.inclusion === 'included').sort((a, b) => b.valueCents - a.valueCents)[0], adj = emptyAdjustments();
  if (prop) adj.assetValues[prop.id] = Math.max(0, prop.valueCents - 7_500_000);
  return { est, e, t, prop, sim: simulate(e, adj, est.id).totals, ready: readiness(s, est.id).score, conflict: valuationConflicts(s, est.id)[0], missing: e.documents.filter((d) => d.status === 'missing'), q: `?estate=${est.id}` };
}
