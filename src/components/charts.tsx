import { usd, usdShort, pct } from '@/domain/util';
import type { Totals } from '@/domain/finance';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

/** Fixed order, checked with the palette validator. Color follows the beneficiary, never the rank. */
export const SERIES = ['#0B8A70', '#C98A1B', '#3E74C4', '#B24A3A', '#6E5AAE'];
const Tip = ({ active, payload }: { active?: boolean; payload?: { payload: { name: string; amount: number; note?: string } }[] }) => active && payload?.[0] ? <div className="rounded-lg border bg-white px-3 py-2 text-[13px] shadow-pop"><strong className="font-semibold">{payload[0].payload.name}</strong><div className="num">{usd(payload[0].payload.amount)}</div>{payload[0].payload.note && <div className="text-xs text-muted">{payload[0].payload.note}</div>}</div> : null;

export function Waterfall({ t, height = 250 }: { t: Totals; height?: number }) {
  let run = t.grossCents;
  const step = (name: string, v: number) => { run -= v; return { name, base: Math.max(0, run), size: v, amount: -v, color: '#C98A1B' }; };
  const data = [{ name: 'Included assets', base: 0, size: t.grossCents, amount: t.grossCents, color: '#123D35' }, step('Liabilities', t.liabilitiesCents), step('Expenses', t.expensesCents), step('Reserves', t.reservesCents), { name: 'Distributable', base: 0, size: t.distributableCents, amount: t.netCents, color: '#0B8A70' }].map((d) => ({ ...d, label: usdShort(d.amount) }));
  return <div role="img" aria-label={`Financial waterfall. ${data.map((d) => `${d.name} ${usd(d.amount)}`).join(', ')}`}><ResponsiveContainer width="100%" height={height}><BarChart data={data} margin={{ top: 22, right: 4, left: 4, bottom: 0 }} barCategoryGap="26%"><CartesianGrid vertical={false} stroke="#E0E7E3" /><XAxis dataKey="name" tickLine={false} axisLine={{ stroke: '#cbd6d0' }} tick={{ fontSize: 11.5, fill: '#5a6a64' }} interval={0} /><YAxis hide domain={[0, 'dataMax']} /><Tooltip content={<Tip />} cursor={{ fill: '#123d350a' }} /><Bar dataKey="base" stackId="a" fill="transparent" isAnimationActive={false} /><Bar dataKey="size" stackId="a" radius={[4, 4, 0, 0]} maxBarSize={56} isAnimationActive={false}>{data.map((d) => <Cell key={d.name} fill={d.color} />)}<LabelList dataKey="label" position="top" style={{ fontSize: 12, fill: '#172522', fontWeight: 600 }} /></Bar></BarChart></ResponsiveContainer></div>;
}
/** One proportional bar plus a direct-labelled list, so identity never depends on color alone. */
export function Allocation({ t }: { t: Totals }) {
  return <div><div className="flex h-7 gap-[2px] overflow-hidden rounded-[4px]" role="img" aria-label={t.allocations.map((a) => `${a.name} ${pct(a.shareBps)}`).join(', ')}>{t.allocations.map((a, i) => <div key={a.beneficiaryId} title={`${a.name}: ${usd(a.cents)}`} style={{ width: `${a.shareBps / 100}%`, background: SERIES[i % SERIES.length] }} />)}{t.shareTotalBps < 10000 && <div title="Unallocated" className="flex-1 bg-[#e6ebe7]" />}</div>
    <ul className="mt-3 divide-y">{t.allocations.map((a, i) => <li key={a.beneficiaryId} className="flex items-center gap-2.5 py-2"><span className="size-2.5 rounded-[3px]" style={{ background: SERIES[i % SERIES.length] }} /><span className="flex-1">{a.name}</span><span className="num w-16 text-right text-muted">{pct(a.shareBps)}</span><span className="num w-28 text-right font-semibold">{usd(a.cents)}</span></li>)}{!t.allocations.length && <li className="py-2 text-muted">No beneficiaries are recorded.</li>}</ul></div>;
}
