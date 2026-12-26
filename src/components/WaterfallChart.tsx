import { usd, usdShort } from '@/domain/util';
import type { Totals } from '@/domain/finance';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const Tip = ({ active, payload }: { active?: boolean; payload?: { payload: { name: string; amount: number; note?: string } }[] }) => active && payload?.[0] ? <div className="rounded-lg border bg-white px-3 py-2 text-[13px] shadow-pop"><strong className="font-semibold">{payload[0].payload.name}</strong><div className="num">{usd(payload[0].payload.amount)}</div>{payload[0].payload.note && <div className="text-xs text-muted">{payload[0].payload.note}</div>}</div> : null;

export default function WaterfallChart({ t, height }: { t: Totals; height: number }) {
  let run = t.grossCents;
  const step = (name: string, v: number) => { run -= v; return { name, base: Math.max(0, run), size: v, amount: -v, color: '#C98A1B' }; };
  const data = [{ name: 'Included assets', base: 0, size: t.grossCents, amount: t.grossCents, color: '#123D35' }, step('Liabilities', t.liabilitiesCents), step('Expenses', t.expensesCents), step('Reserves', t.reservesCents), { name: 'Distributable', base: 0, size: t.distributableCents, amount: t.netCents, color: '#0B8A70' }].map((d) => ({ ...d, label: usdShort(d.amount) }));
  return <div role="img" aria-label={`Financial waterfall. ${data.map((d) => `${d.name} ${usd(d.amount)}`).join(', ')}`}><ResponsiveContainer width="100%" height={height}><BarChart data={data} margin={{ top: 22, right: 4, left: 4, bottom: 0 }} barCategoryGap="26%"><CartesianGrid vertical={false} stroke="#E0E7E3" /><XAxis dataKey="name" tickLine={false} axisLine={{ stroke: '#cbd6d0' }} tick={{ fontSize: 11.5, fill: '#5a6a64' }} interval={0} /><YAxis hide domain={[0, 'dataMax']} /><Tooltip content={<Tip />} cursor={{ fill: '#123d350a' }} /><Bar dataKey="base" stackId="a" fill="transparent" isAnimationActive={false} /><Bar dataKey="size" stackId="a" radius={[4, 4, 0, 0]} maxBarSize={56} isAnimationActive={false}>{data.map((d) => <Cell key={d.name} fill={d.color} />)}<LabelList dataKey="label" position="top" style={{ fontSize: 12, fill: '#172522', fontWeight: 600 }} /></Bar></BarChart></ResponsiveContainer></div>;
}
