import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, Bot, FlaskConical, Pencil } from 'lucide-react';
import { useApp, useStore } from '@/store/store';
import { estateSlice, liquidityWarnings, totalsFor } from '@/domain/finance';
import { nextBestAction, readiness } from '@/domain/readiness';
import { fmtDate, usd } from '@/domain/util';
import { Gate } from '@/components/Gate';
import { Badge, Button, Empty, LinkButton, Notice, PageHeader, Panel, Tabs } from '@/components/ui';
import { Allocation, Waterfall } from '@/components/charts';
import { Twin } from '@/components/Twin';
import { Inventory } from './Assets';
import { People } from './Beneficiaries';
import { DocumentCenter } from './Documents';
import { Tasks } from './Timeline';
import { Messages } from './Communications';
import { Review } from './Distributions';
import { EventList } from './Audit';
import { EstateForm } from './Cases';
import { ReadinessList } from './Dashboard';

export default function Workspace() {
  const { id = '' } = useParams(), s = useApp(), setEstate = useStore((x) => x.setEstate), [p, setP] = useSearchParams(), view = p.get('view') ?? 'overview', [form, setForm] = useState(false);
  useEffect(() => { setEstate(id); }, [id, setEstate]);
  const e = estateSlice(s, id);
  if (!e.estate) return <Panel><Empty title="Estate not found" action={<LinkButton variant="primary" to="/cases">Open estates</LinkButton>}>It may have been removed when demo data was reset.</Empty></Panel>;
  const est = e.estate, t = totalsFor(s, id), r = readiness(s, id), n = nextBestAction(s, id);
  return <Gate need="case.view"><PageHeader title={est.name} sub={<>{est.caseId} · {est.jurisdiction} <Badge tone="good">{est.stage}</Badge></>} actions={<><Button icon={Pencil} need="case.edit" onClick={() => setForm(true)}>Edit estate</Button><LinkButton icon={FlaskConical} to={`/distributions?estate=${id}&tab=simulator`}>Simulate</LinkButton><LinkButton variant="primary" icon={Bot} to={`/assistant?estate=${id}&tab=review`}>Run estate review</LinkButton></>} />
    <Tabs label="Estate workspace" value={view} onChange={(v) => setP({ view: v })} tabs={[{ id: 'overview', label: 'Overview' }, { id: 'twin', label: 'Digital twin' }, { id: 'people', label: 'People', count: e.beneficiaries.length }, { id: 'finance', label: 'Financial inventory', count: e.assets.length }, { id: 'documents', label: 'Documents', count: e.documents.length }, { id: 'timeline', label: 'Timeline' }, { id: 'communications', label: 'Communications' }, { id: 'distributions', label: 'Distributions' }, { id: 'activity', label: 'Activity' }]} />
    {view === 'overview' && <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]"><div className="space-y-4"><div className="panel flex flex-wrap items-center gap-4 !bg-sand p-4"><div className="min-w-60 flex-1"><p className="text-[13px] text-golddeep">Next best action</p><h2 className="text-xl">{n.title}</h2><p className="text-[13px]">{n.why}</p>{n.evidence.length > 0 && <p className="text-xs text-muted">Based on: {n.evidence.join('; ')}</p>}</div><LinkButton variant="primary" to={n.link}>{n.cta}<ArrowRight size={15} /></LinkButton></div>
      <Panel title={`Projected distributable estate: ${usd(t.distributableCents)}`}><Waterfall t={t} /><div className="space-y-2">{liquidityWarnings(t).map((w) => <Notice key={w} tone="gold">{w}</Notice>)}</div></Panel><Panel title="Allocations"><Allocation t={t} /></Panel></div>
      <div className="space-y-4"><Panel title={`Readiness: ${r.score} of 100`}><ReadinessList estateId={id} /></Panel><Panel title="Case details"><dl className="space-y-2">{[['Decedent', est.decedent], ['Date of death', fmtDate(est.dateOfDeath)], ['Court', est.court || 'Not recorded'], ['Executor', est.executor], ['Attorney', est.attorney], ['Updated', fmtDate(est.updatedAt)]].map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl><h3 className="mt-4 text-base">Notes</h3><p className="mt-1 whitespace-pre-line text-muted">{est.notes || 'No notes yet.'}</p></Panel></div></div>}
    {view === 'twin' && <Panel title="Estate digital twin"><Twin estateId={id} /></Panel>}
    {view === 'people' && <People estateId={id} />}{view === 'finance' && <Inventory estateId={id} />}{view === 'documents' && <DocumentCenter embedded estateId={id} />}{view === 'timeline' && <Tasks estateId={id} />}{view === 'communications' && <Messages estateId={id} />}{view === 'distributions' && <Review estateId={id} />}{view === 'activity' && <EventList estateId={id} />}
    <EstateForm open={form} estate={est} onClose={() => setForm(false)} /></Gate>;
}
