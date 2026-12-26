import { Link } from 'react-router-dom';
import { ArrowRight, Bot, Check, FlaskConical } from 'lucide-react';
import { useApp, useStore } from '@/store/store';
import { estateSlice, liquidityWarnings, totalsFor } from '@/domain/finance';
import { alerts, nextBestAction, readiness } from '@/domain/readiness';
import { cap, daysUntil, dueLabel, fmtDate, fmtTime, pct, usd } from '@/domain/util';
import { can } from '@/domain/permissions';
import { Badge, Disclosure, Empty, LinkButton, Meter, Notice, PageHeader, Panel, severityTone, SyntheticTag } from '@/components/ui';
import { Allocation, Waterfall } from '@/components/charts';

export function ReadinessList({ estateId }: { estateId: string }) {
  const r = readiness(useApp(), estateId);
  return <ul className="divide-y">{r.parts.map((p) => <li key={p.key} className="py-2.5 first:pt-0"><details><summary className="list-none"><span className="mb-1.5 flex justify-between gap-2"><span className="font-medium">{p.label} <span className="font-normal text-muted">{p.weight}%</span></span><span className="num">{Math.round(p.score * 100)}%{p.missing.length > 0 && <span className="ml-2 text-golddeep underline underline-offset-2">{p.missing.length} to fix</span>}</span></span><Meter value={p.score * 100} label={p.label} /></summary>{p.missing.length > 0 ? <div className="mt-2 rounded-lg bg-canvas p-3 text-[13px]"><p className="mb-1 text-muted">{p.improve}</p><ul className="space-y-1">{p.missing.map((m, i) => <li key={i}><Link className="link" to={m.link}>{m.text}</Link></li>)}</ul></div> : <p className="mt-2 text-[13px] text-muted">Nothing is missing.</p>}</details></li>)}</ul>;
}
function BeneficiaryHome() {
  const s = useApp(), b = s.beneficiaries.find((x) => x.id === 'ew-olivia');
  if (!b) return <Empty title="No beneficiary record">The demonstration beneficiary was removed. An administrator can reset the demo data.</Empty>;
  const e = estateSlice(s, b.estateId), t = totalsFor(s, b.estateId), mine = t.allocations.find((a) => a.beneficiaryId === b.id)!, msgs = e.messages.filter((m) => m.beneficiaryId === b.id && m.status === 'simulated outbox');
  return <><PageHeader title={`Welcome, ${b.name.split(' ')[0]}`} sub={`${e.estate!.name}. You see only your own information.`} actions={<SyntheticTag />} />
    <div className="grid gap-4 lg:grid-cols-3"><Panel title="Your recorded share"><p className="serif num text-4xl">{pct(b.shareBps)}</p><p className="mt-2">Current projection: <strong className="num">{usd(mine.cents)}</strong></p><p className="mt-2 text-[13px] text-muted">An estimate, not an entitlement. Status: {e.approval?.status ?? 'Draft'}.</p></Panel><Panel title="Estate progress"><p className="text-lg">{e.estate!.stage}</p><p className="mt-2 text-muted">Executor: {e.estate!.executor}</p></Panel><Panel title="Your details"><dl className="space-y-1.5"><div className="flex justify-between"><dt className="text-muted">Email</dt><dd>{b.email}</dd></div><div className="flex justify-between"><dt className="text-muted">Contact by</dt><dd>{b.preference}</dd></div><div className="flex justify-between"><dt className="text-muted">Identity</dt><dd>{b.verified ? 'Verified' : 'Not verified'}</dd></div></dl></Panel></div>
    <Panel className="mt-4" title="Messages to you">{msgs.length ? msgs.map((m) => <article key={m.id} className="border-b py-3 last:border-0"><h3 className="text-base">{m.subject}</h3><p className="text-xs text-muted">{fmtTime(m.updatedAt)}</p><p className="mt-2 whitespace-pre-line">{m.body}</p></article>) : <p className="text-muted">No messages yet.</p>}</Panel></>;
}
/** The short view of one estate: what to do next, three figures and the work that is due. Everything else opens on request. */
export function EstateOverview({ id }: { id: string }) {
  const s = useApp(), toggle = useStore((x) => x.toggleTask), e = estateSlice(s, id), t = totalsFor(s, id), r = readiness(s, id), n = nextBestAction(s, id), al = alerts(s, id), days = s.settings.reminderDays;
  const upcoming = [...e.tasks.filter((x) => x.status !== 'done').map((x) => ({ id: x.id, kind: 'Task', title: x.title, due: x.due, link: `/timeline?estate=${id}&task=${x.id}` })), ...e.filings.filter((f) => f.stage < 3).map((f) => ({ id: f.id, kind: 'Filing', title: f.title, due: f.due, link: `/timeline?estate=${id}&tab=filings` }))].sort((a, b) => a.due.localeCompare(b.due));
  const late = upcoming.filter((x) => daysUntil(x.due) < 0).length, within = upcoming.filter((x) => { const d = daysUntil(x.due); return d >= 0 && d <= days; }).length, cash = t.liquidAfterObligationsCents, warnings = liquidityWarnings(t);
  const stat = 'p-4 hover:bg-mint', label = 'text-[13px] text-muted', big = 'serif num mt-1 block text-[28px]';
  return <div className="space-y-4">
    <section aria-label="Next step" className="panel flex flex-wrap items-center gap-x-6 gap-y-3 border-l-4 !border-l-emerald p-4"><div className="min-w-0 flex-1 basis-64"><p className="text-[13px] text-muted">Next step</p><h2 className="mt-0.5 text-xl">{n.title}</h2><p className="mt-1 text-[13.5px]">{n.why}</p>{n.evidence.length > 0 && <p className="mt-1 text-xs text-muted">Evidence: {n.evidence.join('; ')}</p>}</div><LinkButton variant="primary" to={n.link}>{n.cta}<ArrowRight size={14} /></LinkButton></section>
    <div className="panel grid divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      <Link to={`/distributions?estate=${id}`} className={stat}><span className={label}>Distributable estimate</span><span className={`${big} ${t.insolvent ? 'text-danger' : ''}`}>{usd(t.insolvent ? t.netCents : t.distributableCents)}</span><span className="num text-xs text-muted">{t.insolvent ? 'Obligations exceed assets' : `From ${usd(t.grossCents)} in assets`}</span></Link>
      <Link to={`/assets?estate=${id}`} className={stat}><span className={label}>Available cash</span><span className={`${big} ${cash < 0 ? 'text-danger' : ''}`}>{usd(cash)}</span><span className="text-xs text-muted">{cash < 0 ? 'Short of what is owed' : 'After obligations and reserves'}</span></Link>
      <Link to={`/timeline?estate=${id}`} className={stat} data-testid="stat-upcoming"><span className={label}>Due in {days} day{days === 1 ? '' : 's'}</span><span className={big}>{within}</span><span className={`text-xs ${late ? 'text-danger' : 'text-muted'}`}>{late ? `${late} overdue` : 'Nothing overdue'}</span></Link>
    </div>
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Panel title="Due tasks" pad={false} aside={<Link className="link text-[13px]" to={`/timeline?estate=${id}&add=1`}>Add task</Link>}>{upcoming.length ? <ul className="divide-y" data-testid="deadlines">{upcoming.slice(0, 5).map((x) => { const d = daysUntil(x.due), task = e.tasks.find((y) => y.id === x.id); return <li key={x.id} className="flex items-center gap-3 px-4 py-2.5">{task ? <button aria-label={`Complete ${x.title}`} title={task.status === 'blocked' ? 'Waiting for an earlier task' : 'Mark complete'} disabled={task.status === 'blocked' || !can(s.role, 'task.edit')} onClick={() => toggle(x.id)} className="group grid size-6 shrink-0 place-items-center rounded-full border-2 border-[#9fb3aa] hover:border-emerald disabled:border-dashed disabled:opacity-60"><Check size={13} className="opacity-0 group-hover:opacity-100 group-disabled:opacity-0" /></button> : <span className="w-6" />}<Link to={x.link} className="min-w-0 flex-1 hover:text-emerald"><span className="block font-medium [overflow-wrap:anywhere]">{x.title}</span><span className="text-xs text-muted">{x.kind}, {fmtDate(x.due)}</span></Link><Badge tone={d < 0 ? 'bad' : d <= days ? 'warn' : 'neutral'}>{dueLabel(x.due)}</Badge></li>; })}</ul> : <Empty title="No open tasks">Add a task to track the next step.</Empty>}</Panel>
      <div className="space-y-3">
        <Disclosure open title="How the estimate is calculated" aside={<Link className="link text-[13px]" to={`/assets?estate=${id}`}>Open assets</Link>}><Waterfall t={t} height={210} />{warnings[0] && <Notice tone={t.insolvent || cash < 0 ? 'bad' : 'gold'}>{warnings[0]}</Notice>}</Disclosure>
        <Disclosure title="Beneficiary shares" aside={<Badge tone={e.approval?.status === 'Approved simulation' ? 'good' : 'neutral'}>{e.approval?.status ?? 'Draft'}</Badge>}><Allocation t={t} />{!t.sharesValid && t.allocations.length > 0 && <Notice tone="bad">Shares total {pct(t.shareTotalBps)}. They must total 100% before approval.</Notice>}</Disclosure>
        <Disclosure id="readiness" title={`Readiness: ${r.score} of 100`}><ReadinessList estateId={id} /></Disclosure>
        <Disclosure title={`Alerts: ${al.length}`}>{al.length ? <ul className="-m-4 divide-y">{al.map((a) => <li key={a.id}><Link to={a.link} className="flex items-center gap-3 px-4 py-2.5 hover:bg-mint"><Badge tone={severityTone(a.severity)}>{cap(a.severity)}</Badge><span className="min-w-0 flex-1">{a.title}</span><ArrowRight size={14} className="shrink-0 text-muted" /></Link></li>)}</ul> : <p className="text-muted">Nothing needs attention.</p>}</Disclosure>
      </div>
    </div></div>;
}
export default function Dashboard() {
  const s = useApp(), id = s.estateId, e = estateSlice(s, id).estate;
  if (s.role === 'beneficiary') return <BeneficiaryHome />;
  if (!e) return <Panel><Empty title="No estate selected" action={<LinkButton variant="primary" to="/cases">Open estates</LinkButton>} /></Panel>;
  return <><PageHeader title={e.name} sub={`${e.caseId}, ${e.stage}`} actions={<><LinkButton to={`/assistant?estate=${id}&tab=review`} icon={Bot}>Review estate</LinkButton><LinkButton to={`/distributions?estate=${id}&tab=simulator`} icon={FlaskConical}>Try scenario</LinkButton></>} /><EstateOverview id={id} /></>;
}
