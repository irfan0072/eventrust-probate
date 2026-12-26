import type { AppState } from '@/domain/types';
import type { Answer } from './orchestrator';
import { AveryResponse, unsupportedFigures, type AveryRequest } from './contract';

export type ProviderStatus = { available: boolean; model?: string };
let cached: Promise<ProviderStatus> | null = null;
/** Static hosts return HTML for unknown paths, so the content type is checked before the reply is trusted. */
export const providerStatus = () => (cached ??= fetch('/api/avery', { signal: AbortSignal.timeout(4000) })
  .then(async (r) => (r.ok && r.headers.get('content-type')?.includes('json') ? ((await r.json()) as ProviderStatus) : { available: false })).catch(() => ({ available: false })));

/** Rephrases a verified local answer with a model. Any failure returns the local answer with the reason in the trace. */
export async function enhance(a: Answer, question: string, s: AppState, estateId: string): Promise<Answer> {
  const t0 = performance.now(), note = (status: 'completed' | 'failed' | 'skipped', result: string) => ({ agent: 'orchestrator' as const, name: 'Model provider', status, ms: performance.now() - t0, refs: [estateId], result });
  if (a.confidence === 'insufficient' || a.draft) return { ...a, trace: [...a.trace, note('skipped', 'Not needed for this answer')] };
  if (!(await providerStatus()).available) return { ...a, trace: [...a.trace, note('skipped', 'No provider is configured on this deployment. Local Rules answered.')] };
  const body: AveryRequest = { question, facts: [a.text, ...a.bullets].map((x) => x.slice(0, 900)).slice(0, 16), sources: a.refs.slice(0, 8).map((r) => ({ id: r.id, label: r.label.slice(0, 200), quote: (r.quote ?? '').slice(0, 1200) })) };
  try {
    const r = await fetch('/api/avery', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(28000) });
    if (!r.ok) throw new Error(`Provider returned ${r.status}`);
    const out = AveryResponse.parse(await r.json()), known = new Set(a.refs.map((x) => x.id));
    if (out.citedIds.some((id) => !known.has(id))) throw new Error('The reply cited an unknown source');
    if (unsupportedFigures(out.text, body.facts).length) throw new Error('The reply contained a figure that no record supports');
    return { ...a, mode: 'Live AI', text: out.text, trace: [...a.trace, note('completed', `Validated reply for ${s.estates.find((e) => e.id === estateId)?.caseId}`)] };
  } catch (err) {
    return { ...a, trace: [...a.trace, note('failed', `${err instanceof Error ? err.message : 'Provider error'}. Local Rules answered.`)] };
  }
}
