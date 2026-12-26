import { lazy, Suspense } from 'react';
import { usd, pct } from '@/domain/util';
import type { Totals } from '@/domain/finance';

/** Fixed order, checked with the palette validator. Color follows the beneficiary, never the rank. */
export const SERIES = ['#0B8A70', '#C98A1B', '#3E74C4', '#B24A3A', '#6E5AAE'];
const Chart = lazy(() => import('./WaterfallChart'));
/** The chart library loads only when a chart is on the page. */
export const Waterfall = ({ t, height = 250 }: { t: Totals; height?: number }) => <Suspense fallback={<div role="status" aria-label="Loading chart" style={{ height }} />}><Chart t={t} height={height} /></Suspense>;
/** One proportional bar plus a direct-labelled list, so identity never depends on color alone. */
export function Allocation({ t }: { t: Totals }) {
  return <div><div className="flex h-7 gap-[2px] overflow-hidden rounded-[4px]" role="img" aria-label={t.allocations.map((a) => `${a.name} ${pct(a.shareBps)}`).join(', ')}>{t.allocations.map((a, i) => <div key={a.beneficiaryId} title={`${a.name}: ${usd(a.cents)}`} style={{ width: `${a.shareBps / 100}%`, background: SERIES[i % SERIES.length] }} />)}{t.shareTotalBps < 10000 && <div title="Unallocated" className="flex-1 bg-[#e6ebe7]" />}</div>
    <ul className="mt-3 divide-y">{t.allocations.map((a, i) => <li key={a.beneficiaryId} className="flex items-center gap-2.5 py-2"><span className="size-2.5 rounded-[3px]" style={{ background: SERIES[i % SERIES.length] }} /><span className="flex-1">{a.name}</span><span className="num w-16 text-right text-muted">{pct(a.shareBps)}</span><span className="num w-28 text-right font-semibold">{usd(a.cents)}</span></li>)}{!t.allocations.length && <li className="py-2 text-muted">No beneficiaries are recorded.</li>}</ul></div>;
}
