import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Play } from 'lucide-react';
import { APP_NAV, EXTRA_ROUTES, GOV_NAV, REF_NAV } from '@/config/nav';
import { ClaimList, DrawThree } from '@/components/Claims';
import { STEPS, useWalkthrough } from '@/components/Walkthrough';
import { Button, LinkButton, PageHeader, Panel, Tabs } from '@/components/ui';

export default function Judges() {
  const start = useWalkthrough(), [tab, setTab] = useState<'explore' | 'verify' | 'govern'>('explore');
  const list = (xs: { to: string; label: string; desc: string }[]) => <ul className="divide-y">{xs.map((n) => <li key={n.to}><Link to={n.to} className="group flex items-center gap-3 px-1 py-2.5"><span className="min-w-0 flex-1"><span className="font-medium group-hover:text-emerald">{n.label}</span><span className="ml-2 text-xs text-muted">{n.to}</span><span className="block text-[13px] text-muted">{n.desc}</span></span><ArrowRight size={15} className="text-muted" /></Link></li>)}</ul>;
  return <><PageHeader title="Judge Hub" sub="Everything needed to evaluate EverTrust. No login, payment, file or API key is required." actions={<><LinkButton to="/demo-user">Executor demo</LinkButton><LinkButton to="/demo-admin">Administrator demo</LinkButton></>} />
    <section className="mb-5 grid overflow-hidden rounded-xl bg-evergreen text-white lg:grid-cols-[1fr_1.4fr]"><div className="p-6"><h2 className="text-[26px]">Two-minute walkthrough</h2><p className="mt-2 text-[#c5d8d1]">Seven steps through one estate, from review to audit trail. Leave at any point.</p><Button variant="gold" className="mt-4" icon={Play} onClick={start}>Start walkthrough</Button></div><ol className="grid gap-x-6 border-t border-white/15 p-6 sm:grid-cols-2 lg:border-l lg:border-t-0">{STEPS.map((x, i) => <li key={x.title} className="flex gap-2.5 py-1"><span className="num text-[#e3cfa8]">{i + 1}</span>{x.title}</li>)}</ol></section>
    <Tabs label="Evaluation journeys" value={tab} onChange={(v) => setTab(v as typeof tab)} tabs={[{ id: 'explore', label: 'Explore product' }, { id: 'verify', label: 'Verify claims' }, { id: 'govern', label: 'Inspect governance' }]} />
    {tab === 'explore' && <div className="grid gap-4 lg:grid-cols-2"><Panel title="Product">{list([{ to: '/cases/eleanor-whitmore', label: "Eleanor Whitmore's estate", desc: 'The flagship case workspace' }, { to: '/cases/eleanor-whitmore?view=twin', label: 'Digital twin map', desc: 'People, assets, documents and tasks linked by evidence' }, ...APP_NAV])}</Panel><Panel title="Evaluation and reference">{list([...REF_NAV.filter((x) => x.to !== '/judges'), ...EXTRA_ROUTES])}</Panel></div>}
    {tab === 'verify' && <div className="space-y-5"><DrawThree /><ClaimList /></div>}
    {tab === 'govern' && <div className="grid gap-4 lg:grid-cols-2"><Panel title="Controls and records">{list([...GOV_NAV, { to: '/admin?as=admin&tab=automation', label: 'Reminder threshold', desc: 'Change it and watch the alerts update' }, { to: '/admin?as=admin&tab=agents', label: 'Agent switches', desc: 'A disabled agent changes the next review' }, { to: '/admin?as=admin&tab=policies', label: 'Approval policies', desc: 'What must be true before approval' }, { to: '/assistant?as=executor&tab=memory', label: 'Memory inspector', desc: 'View, correct and clear saved facts' }])}</Panel><Panel title="Documentation">{list(REF_NAV.filter((x) => ['/security', '/data', '/architecture', '/docs', '/prompt', '/project'].includes(x.to)))}</Panel></div>}</>;
}
