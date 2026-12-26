import { Link } from 'react-router-dom';
import { ArrowRight, Settings2, Gavel } from 'lucide-react';
import { useApp } from '@/store/store';
import { totalsFor, simulate, estateSlice, emptyAdjustments } from '@/domain/finance';
import { nextBestAction, readiness } from '@/domain/readiness';
import { usd, pct } from '@/domain/util';
import { Logo } from '@/components/Logo';
import { LinkButton, Meter } from '@/components/ui';
import { Allocation, Waterfall } from '@/components/charts';
import { REF_NAV } from '@/config/nav';
import { DISCLAIMER } from '@/ai/drafts';
import { useEffect } from 'react';

export default function Landing() {
  const s = useApp(), id = s.estates.some((e) => e.id === 'eleanor-whitmore') ? 'eleanor-whitmore' : s.estates[0].id, e = estateSlice(s, id), t = totalsFor(s, id), r = readiness(s, id), n = nextBestAction(s, id);
  const prop = e.assets.find((a) => a.category === 'Real property'), sim = simulate(e, { ...emptyAdjustments(), assetValues: prop ? { [prop.id]: Math.max(0, prop.valueCents - 7500000) } : {} }, id).totals;
  useEffect(() => { document.title = 'EverTrust: probate and estate administration'; }, []);
  return <div className="min-h-dvh bg-canvas">
    <header className="border-b bg-surface"><div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6"><Link to="/" aria-label="EverTrust home"><Logo /></Link><nav aria-label="Site" className="ml-auto flex flex-wrap items-center gap-x-5 gap-y-1 text-[13.5px]"><Link className="hover:text-emerald" to="/features">Feature claims</Link><Link className="hover:text-emerald" to="/docs">Documentation</Link><Link className="hover:text-emerald" to="/security">Security</Link><Link to="/judges" className="font-semibold text-golddeep hover:underline">Judge Hub</Link></nav></div></header>
    <main className="mx-auto max-w-[1200px] px-4 sm:px-6">
      <section className="grid items-end gap-6 py-10 md:grid-cols-[1.3fr_1fr] md:py-14"><h1 className="text-[clamp(34px,5vw,56px)] leading-[1.06]">Every estate. Every obligation. Clearly managed.</h1><div><p className="text-[16px] text-muted">EverTrust connects the documents, finances, deadlines and people in a probate case. Change one record and every projection, alert and allocation follows.</p><div className="mt-5 flex flex-wrap gap-2.5"><LinkButton to="/demo-user" variant="primary" icon={ArrowRight}>Launch Live Demo</LinkButton><LinkButton to="/demo-admin" icon={Settings2}>Explore Admin</LinkButton><LinkButton to="/judges" variant="gold" icon={Gavel}>Judge Hub</LinkButton></div></div></section>
      <section aria-label="Live application preview" className="panel overflow-hidden !shadow-pop">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-evergreen px-5 py-3 text-white"><span className="serif text-lg">{e.estate!.name}</span><span className="text-[13px] text-[#c5d8d1]">{e.estate!.caseId} · {e.estate!.stage}</span><span className="ml-auto text-xs text-[#e3cfa8]">Live preview from synthetic data</span></div>
        <div className="grid lg:grid-cols-[1.25fr_1fr]"><div className="border-b p-5 lg:border-b-0 lg:border-r"><p className="text-muted">Projected distributable estate</p><p className="serif num text-[40px]">{usd(t.distributableCents)}</p><Waterfall t={t} height={220} /></div>
          <div className="flex flex-col p-5"><p className="mb-2 text-muted">Beneficiary allocations</p><Allocation t={t} /><div className="mt-4 border-t pt-4"><div className="mb-1.5 flex justify-between"><span>Readiness</span><strong className="num">{r.score} of 100</strong></div><Meter value={r.score} label="Readiness" /><p className="mt-4 text-xs text-muted">Next best action</p><p className="font-medium">{n.title}</p><p className="text-[13px] text-muted">{n.why}</p></div></div></div>
      </section>
      <section className="grid gap-8 py-14 md:grid-cols-[1fr_1.15fr]"><div><h2 className="text-[30px]">What changes if the property sells for $75,000 less?</h2><p className="mt-3 text-muted">The estate digital twin links people, assets, documents, liabilities and tasks. Explore a question on a copy. The original records stay as they are until a person confirms a change.</p><LinkButton className="mt-5" to={`/distributions?as=executor&estate=${id}&tab=simulator&preset=property&amount=7500000`} icon={ArrowRight}>Open this scenario</LinkButton></div>
        <div className="panel overflow-x-auto"><table className="w-full"><thead><tr><th className="th">Record</th><th className="th !text-right">Today</th><th className="th !text-right">Simulated</th></tr></thead><tbody><tr><td className="td">Distributable estate</td><td className="td num text-right">{usd(t.distributableCents)}</td><td className="td num text-right font-semibold">{usd(sim.distributableCents)}</td></tr>{t.allocations.map((a, i) => <tr key={a.beneficiaryId}><td className="td">{a.name} <span className="text-muted">{pct(a.shareBps)}</span></td><td className="td num text-right">{usd(a.cents)}</td><td className="td num text-right font-semibold">{usd(sim.allocations[i].cents)}</td></tr>)}</tbody></table></div></section>
      <section className="grid gap-x-10 gap-y-7 border-t py-12 sm:grid-cols-2 lg:grid-cols-3">{[['Reviews that show their sources', 'Avery runs six specialist checks. Each finding links to the record or passage behind it.', '/assistant?as=executor&tab=review'], ['Filings and deadlines in order', 'Tasks unlock when their prerequisites finish. Filing references are always entered by a person.', '/timeline?as=executor'], ['Messages that protect privacy', "A draft that reveals another beneficiary's allocation cannot be approved.", '/communications?as=executor']].map(([h, p, l]) => <div key={h}><h3 className="text-xl">{h}</h3><p className="mt-1.5 text-muted">{p}</p><Link className="link mt-2 inline-block" to={l}>See it work</Link></div>)}</section>
    </main>
    <footer className="border-t bg-surface"><div className="mx-auto max-w-[1200px] px-4 py-7 text-[13px] sm:px-6"><nav aria-label="All deliverables" className="flex flex-wrap gap-x-5 gap-y-2">{REF_NAV.map((x) => <Link key={x.to} to={x.to} className="hover:text-emerald hover:underline">{x.label}</Link>)}</nav><p className="mt-4 text-xs text-muted">{DISCLAIMER} All people, estates and amounts are fictional.</p></div></footer>
  </div>;
}
