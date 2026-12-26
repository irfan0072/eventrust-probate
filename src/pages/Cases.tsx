import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Pencil, Plus } from 'lucide-react';
import { useApp, useStore } from '@/store/store';
import { STAGES, type Estate, type Stage } from '@/domain/types';
import { totalsFor } from '@/domain/finance';
import { alerts, readiness } from '@/domain/readiness';
import { dayOffset, fmtDate, usd } from '@/domain/util';
import { Gate } from '@/components/Gate';
import { Badge, Button, Dialog, Empty, IconButton, Input, Meter, PageHeader, Select, TableWrap, Textarea } from '@/components/ui';

export function EstateForm({ estate, open, onClose, onSaved }: { estate?: Estate; open: boolean; onClose(): void; onSaved?(id: string): void }) {
  const save = useStore((x) => x.saveEstate), blank = { decedent: '', dateOfDeath: dayOffset(-30), jurisdiction: '', court: '', executor: '', attorney: 'Sarah Mitchell', stage: 'Intake' as Stage, notes: '' };
  const [f, setF] = useState<Partial<Estate> & { decedent: string }>(estate ?? blank), [was, setWas] = useState(open);
  if (was !== open) { setWas(open); if (open) setF(estate ?? blank); }
  const on = (k: keyof Estate) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = () => { const id = save(f); if (id) { onClose(); onSaved?.(id); } };
  return <Dialog open={open} onClose={onClose} title={estate ? 'Edit estate' : 'New estate'} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" need="case.edit" onClick={submit}>Save estate</Button></>}><form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
    <Input className="sm:col-span-2" label="Decedent's full name" required value={f.decedent} onChange={on('decedent')} hint="Use fictional names in this demo." /><Input label="Date of death" type="date" value={f.dateOfDeath} onChange={on('dateOfDeath')} /><Select label="Stage" options={STAGES} value={f.stage} onChange={on('stage')} />
    <Input label="Jurisdiction" value={f.jurisdiction} onChange={on('jurisdiction')} placeholder="State, country" /><Input label="Court" value={f.court} onChange={on('court')} /><Input label="Executor" value={f.executor} onChange={on('executor')} /><Input label="Attorney" value={f.attorney} onChange={on('attorney')} /><Textarea className="sm:col-span-2" label="Notes" value={f.notes} onChange={on('notes')} /><button type="submit" className="hidden" />{!estate && <p className="text-[13px] text-muted sm:col-span-2">A new estate in intake gets a six-task checklist.</p>}</form></Dialog>;
}
type Key = 'decedent' | 'stage' | 'value' | 'readiness' | 'updatedAt';
export default function Cases() {
  const s = useApp(), nav = useNavigate(), [p] = useSearchParams(), [q, setQ] = useState(p.get('q') ?? ''), [stage, setStage] = useState('All stages'), [ex, setEx] = useState('All executors'), [sort, setSort] = useState<{ k: Key; d: 1 | -1 }>({ k: 'updatedAt', d: -1 }), [form, setForm] = useState<{ open: boolean; e?: Estate }>({ open: false });
  const rows = s.estates.map((e) => ({ e, value: totalsFor(s, e.id).distributableCents, readiness: readiness(s, e.id).score, alerts: alerts(s, e.id).length }))
    .filter(({ e }) => (stage === 'All stages' || e.stage === stage) && (ex === 'All executors' || e.executor === ex) && [e.name, e.caseId, e.executor, e.attorney, e.jurisdiction, e.notes].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => { const v = (r: typeof a): string | number => (sort.k === 'value' ? r.value : sort.k === 'readiness' ? r.readiness : sort.k === 'stage' ? STAGES.indexOf(r.e.stage) : r.e[sort.k]), x = v(a), y = v(b); return (typeof x === 'number' ? x - (y as number) : x.localeCompare(y as string)) * sort.d; });
  const th = (k: Key, label: string) => <th className="th" aria-sort={sort.k === k ? (sort.d === 1 ? 'ascending' : 'descending') : 'none'}><button className="inline-flex items-center gap-1 hover:text-ink" onClick={() => setSort({ k, d: sort.k === k && sort.d === 1 ? -1 : 1 })}>{label}{sort.k === k && (sort.d === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}</button></th>;
  return <Gate need="case.view"><PageHeader title="Estates" sub={`${s.estates.length} estates. All records are fictional.`} actions={<Button variant="primary" icon={Plus} need="case.edit" onClick={() => setForm({ open: true })}>New estate</Button>} />
    <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_210px_210px]"><Input label="Search estates" type="search" placeholder="Name, case ID, person or notes" value={q} onChange={(e) => setQ(e.target.value)} /><Select label="Stage" options={['All stages', ...STAGES]} value={stage} onChange={(e) => setStage(e.target.value)} /><Select label="Executor" options={['All executors', ...new Set(s.estates.map((e) => e.executor))]} value={ex} onChange={(e) => setEx(e.target.value)} /></div>
    <div className="panel overflow-hidden">{rows.length ? <TableWrap><thead><tr>{th('decedent', 'Estate')}{th('stage', 'Stage')}<th className="th">Executor</th>{th('value', 'Distributable')}{th('readiness', 'Readiness')}<th className="th">Alerts</th>{th('updatedAt', 'Updated')}<th className="th"><span className="sr-only">Actions</span></th></tr></thead><tbody>{rows.map(({ e, value, readiness: r, alerts: n }) => <tr key={e.id} className="hover:bg-canvas"><td className="td min-w-52"><Link to={`/cases/${e.id}`} className="font-medium hover:text-emerald">{e.name}</Link><span className="block text-xs text-muted">{e.caseId} · {e.jurisdiction}</span></td><td className="td"><Badge tone={e.stage === 'Completed' ? 'good' : 'neutral'}>{e.stage}</Badge></td><td className="td whitespace-nowrap">{e.executor}</td><td className="td num">{usd(value)}</td><td className="td"><div className="flex w-28 items-center gap-2"><Meter value={r} label="Readiness" /><span className="num text-xs">{r}</span></div></td><td className="td num">{n}</td><td className="td whitespace-nowrap text-muted">{fmtDate(e.updatedAt)}</td><td className="td"><IconButton label={`Edit ${e.name}`} icon={Pencil} onClick={() => setForm({ open: true, e })} /></td></tr>)}</tbody></TableWrap> : <Empty title="No estates match" action={<Button onClick={() => { setQ(''); setStage('All stages'); setEx('All executors'); }}>Clear filters</Button>}>Try a different name or stage.</Empty>}</div>
    <EstateForm open={form.open} estate={form.e} onClose={() => setForm({ open: false, e: form.e })} onSaved={(id) => { if (!form.e) nav(`/cases/${id}`); }} /></Gate>;
}
