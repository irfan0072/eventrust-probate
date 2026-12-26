import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Bot, Pencil } from 'lucide-react';
import { useApp, useStore } from '@/store/store';
import { estateSlice } from '@/domain/finance';
import { fmtDate } from '@/domain/util';
import { Gate } from '@/components/Gate';
import { Button, Disclosure, Empty, LinkButton, PageHeader, Panel, Tabs } from '@/components/ui';
import { Twin } from '@/components/Twin';
import { Inventory } from './Assets';
import { People } from './Beneficiaries';
import { DocumentCenter } from './Documents';
import { Tasks } from './Timeline';
import { Messages } from './Communications';
import { Review } from './Distributions';
import { EventList } from './Audit';
import { EstateForm } from './Cases';
import { EstateOverview } from './Dashboard';

export default function Workspace() {
  const { id = '' } = useParams(), s = useApp(), setEstate = useStore((x) => x.setEstate), [p, setP] = useSearchParams(), view = p.get('view') ?? 'overview', [form, setForm] = useState(false);
  useEffect(() => { setEstate(id); }, [id, setEstate]);
  const e = estateSlice(s, id);
  if (!e.estate) return <Panel><Empty page title="Estate not found" action={<LinkButton variant="primary" to="/cases">Open estates</LinkButton>}>It may have been removed when sample data was reset.</Empty></Panel>;
  const est = e.estate, MAIN = [{ id: 'overview', label: 'Overview' }, { id: 'twin', label: 'Estate map' }, { id: 'activity', label: 'Activity' }];
  // Older links open one work area inside this page. Its tab appears only then, because the main menu has the same areas.
  const LINKED: Record<string, string> = { people: 'Beneficiaries', finance: 'Assets', documents: 'Documents', timeline: 'Tasks', communications: 'Messages', distributions: 'Distributions' };
  return <Gate need="case.view"><PageHeader title={est.name} sub={`${est.caseId}, ${est.stage}`} actions={<><Button icon={Pencil} need="case.edit" onClick={() => setForm(true)}>Edit estate</Button><LinkButton icon={Bot} to={`/assistant?estate=${id}&tab=review`}>Review estate</LinkButton></>} />
    <Tabs label="Estate" value={view} onChange={(v) => setP({ view: v })} tabs={[...MAIN, ...(LINKED[view] ? [{ id: view, label: LINKED[view] }] : [])]} />
    {view === 'overview' && <div className="space-y-4"><EstateOverview id={id} /><Disclosure title="Estate details"><dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">{[['Jurisdiction', est.jurisdiction], ['Date of death', fmtDate(est.dateOfDeath)], ['Court', est.court || 'Not recorded'], ['Executor', est.executor], ['Attorney', est.attorney], ['Updated', fmtDate(est.updatedAt)]].map(([k, v]) => <div key={k}><dt className="text-[13px] text-muted">{k}</dt><dd className="[overflow-wrap:anywhere]">{v}</dd></div>)}</dl><p className="mt-4 whitespace-pre-line">{est.notes || 'No notes yet.'}</p></Disclosure></div>}
    {view === 'twin' && <Panel title="Estate map"><Twin estateId={id} /></Panel>}
    {view === 'people' && <People estateId={id} />}{view === 'finance' && <Inventory estateId={id} />}{view === 'documents' && <DocumentCenter embedded estateId={id} />}{view === 'timeline' && <Tasks estateId={id} />}{view === 'communications' && <Messages estateId={id} />}{view === 'distributions' && <Review estateId={id} />}{view === 'activity' && <EventList estateId={id} />}
    <EstateForm open={form} estate={est} onClose={() => setForm(false)} /></Gate>;
}
