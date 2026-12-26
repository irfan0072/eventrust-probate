import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, Bot, ChevronRight, Menu, PanelLeftClose, PanelLeftOpen, Search, X } from 'lucide-react';
import { useApp, useStore } from '@/store/store';
import { APP_NAV, EXTRA_ROUTES, FINANCE_NAV, GOV_NAV, PRIMARY_NAV, REF_NAV, SECONDARY_NAV, type NavItem } from '@/config/nav';
import { alerts } from '@/domain/readiness';
import { can, ROLES } from '@/domain/permissions';
import type { Role } from '@/domain/types';
import { Badge, Button, Confirm, cx, Dialog, IconButton, severityTone } from './ui';
import { Logo, Mark } from './Logo';
import { Avery } from './Avery';
import { Walkthrough } from './Walkthrough';
import { usd } from '@/domain/util';

const TITLES = Object.fromEntries([...APP_NAV, ...GOV_NAV, ...REF_NAV, ...EXTRA_ROUTES].map((n) => [n.to, n.label]));

/** Applies ?as= and ?estate= so every deep link opens the right role and case. */
export function useDeepLink() {
  const [p] = useSearchParams(), setRole = useStore((x) => x.setRole), setEstate = useStore((x) => x.setEstate), as = p.get('as'), estate = p.get('estate');
  useEffect(() => { if (as && as in ROLES) setRole(as as Role); }, [as, setRole]);
  useEffect(() => { if (estate) setEstate(estate); }, [estate, setEstate]);
}

export function Toasts() {
  const { toasts, dismissToast } = useStore();
  return <div aria-live="polite" className="no-print fixed bottom-4 left-1/2 z-[60] flex w-[min(92vw,460px)] -translate-x-1/2 flex-col gap-2">{toasts.map((t) => <div key={t.id} className={cx('rise flex items-center gap-3 rounded-lg px-4 py-3 text-[13.5px] text-white shadow-pop', t.kind === 'error' ? 'bg-danger' : 'bg-evergreen')}><span className="flex-1">{t.text}</span><button aria-label="Dismiss" className="-m-1.5 grid size-8 shrink-0 place-items-center" onClick={() => dismissToast(t.id)}><X size={15} /></button></div>)}</div>;
}

function GlobalSearch({ open, onClose }: { open: boolean; onClose(): void }) {
  const s = useApp(), nav = useNavigate(), [q, setQ] = useState(''), [i, setI] = useState(0);
  const results = useMemo(() => {
    const t = q.trim().toLowerCase(), pages = [...APP_NAV, ...GOV_NAV, ...REF_NAV].map((n) => ({ kind: 'Page', title: n.label, sub: n.desc, to: n.to }));
    if (!t) return pages.slice(0, 9);
    const m = (...xs: string[]) => xs.join(' ').toLowerCase().includes(t), nm = (id: string) => s.estates.find((e) => e.id === id)?.decedent ?? '';
    const rec = can(s.role, 'case.view') ? [
      ...s.estates.filter((e) => m(e.name, e.caseId, e.executor, e.jurisdiction)).map((e) => ({ kind: 'Estate', title: e.name, sub: `${e.caseId} · ${e.stage}`, to: `/cases/${e.id}` })),
      ...s.assets.filter((a) => m(a.name, a.category)).map((a) => ({ kind: 'Asset', title: a.name, sub: `${usd(a.valueCents)} · ${nm(a.estateId)}`, to: `/assets?estate=${a.estateId}&record=${a.id}` })),
      ...s.beneficiaries.filter((b) => m(b.name, b.email)).map((b) => ({ kind: 'Beneficiary', title: b.name, sub: `${b.relationship} · ${nm(b.estateId)}`, to: `/beneficiaries?estate=${b.estateId}&record=${b.id}` })),
      ...s.documents.filter((d) => m(d.title, d.category, ...d.sections.map((x) => x.text))).map((d) => ({ kind: 'Document', title: d.title, sub: `${d.category} · ${nm(d.estateId)}`, to: `/documents?estate=${d.estateId}&doc=${d.id}` })),
      ...s.tasks.filter((x) => m(x.title, x.owner)).map((x) => ({ kind: 'Task', title: x.title, sub: `${x.owner} · ${nm(x.estateId)}`, to: `/timeline?estate=${x.estateId}&task=${x.id}` })),
    ] : [];
    return [...rec, ...pages.filter((p) => m(p.title, p.sub))].slice(0, 14);
  }, [q, s]);
  useEffect(() => setI(0), [q]);
  const go = (to: string) => { onClose(); setQ(''); nav(to); };
  return <Dialog open={open} onClose={onClose} title="Search" wide>
    <input autoFocus aria-label="Search estates, records and pages" className="field" placeholder="Estate, asset, person, document or page" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(results.length - 1, x + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)); } if (e.key === 'Enter' && results[i]) go(results[i].to); }} />
    <ul className="mt-3 min-h-48">{results.map((r, n) => <li key={r.kind + r.to + n}><button onClick={() => go(r.to)} onMouseEnter={() => setI(n)} className={cx('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left', n === i && 'bg-mint')}><Badge>{r.kind}</Badge><span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.title}</span><span className="block truncate text-xs text-muted">{r.sub}</span></span><ChevronRight size={15} className="text-muted" /></button></li>)}</ul>
    {!results.length && <p className="py-6 text-center text-muted">No record matches "{q}". Try a name or a case ID.</p>}
  </Dialog>;
}

function Reset({ open, onClose }: { open: boolean; onClose(): void }) {
  const { setRole, reset } = useStore(), role = useStore((x) => x.s.role);
  // Only the sample administrator may reset, so the visitor's own role is put back afterwards.
  return <Confirm open={open} danger title="Reset sample data?" confirm="Reset sample data" onClose={onClose} onConfirm={() => { setRole('admin'); reset(); setRole(role); }}>Your changes in this browser are deleted, including the audit history. This cannot be undone.</Confirm>;
}
export function AppLayout() {
  useDeepLink();
  const s = useApp(), { setRole, setEstate, toast } = useStore(), saved = useStore((x) => x.saved), nav = useNavigate(), loc = useLocation();
  const [slim, setSlim] = useState(() => { try { return localStorage.getItem('evertrust.nav') === 'slim'; } catch { return false; } });
  const [mobile, setMobile] = useState(false), [search, setSearch] = useState(false), [bell, setBell] = useState(false), [avery, setAvery] = useState(false), [wipe, setWipe] = useState(false), main = useRef<HTMLElement>(null);
  const list = useMemo(() => (can(s.role, 'case.view') ? alerts(s) : []), [s]), seg = loc.pathname.split('/').filter(Boolean), estate = s.estates.find((e) => e.id === s.estateId);
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(true); } if (e.key === 'Escape') { setMobile(false); setBell(false); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  useEffect(() => { setMobile(false); setBell(false); window.scrollTo(0, 0); document.title = `${TITLES[loc.pathname] ?? (seg[0] === 'cases' ? 'Estate workspace' : 'EverTrust')} · EverTrust`; }, [loc.pathname]); // eslint-disable-line
  const toggle = () => setSlim((v) => { try { localStorage.setItem('evertrust.nav', v ? 'wide' : 'slim'); } catch { /* preference only */ } return !v; });
  const pickEstate = (id: string) => { setEstate(id); if (seg[0] === 'cases' && seg[1]) nav(`/cases/${id}`); else if (loc.search) nav(loc.pathname); };
  const allowed = (n: NavItem) => !n.need || can(s.role, n.need), money = [...FINANCE_NAV].some((n) => n.to === loc.pathname) && can(s.role, 'finance.view');
  const item = (n: NavItem, narrow: boolean) => { const on = loc.pathname === n.to || loc.pathname.startsWith(`${n.to}/`) || !!n.also?.includes(loc.pathname); return <Link key={n.to} to={n.to} title={narrow ? n.label : undefined} aria-label={narrow ? n.label : undefined} aria-current={on ? 'page' : undefined} className={cx('flex min-h-10 items-center gap-3 rounded-[7px] px-3 py-1.5 text-[13.5px] transition-colors', on ? 'bg-white/14 font-medium text-white' : 'text-[#c5d8d1] hover:bg-white/8 hover:text-white', narrow && 'justify-center px-0')}><n.icon size={17} aria-hidden className="shrink-0" />{!narrow && <span className="truncate">{n.label}</span>}</Link>; };
  const side = (narrow: boolean) => <>
    <Link to="/" className={cx('mb-4 flex items-center px-3 pt-1', narrow && 'justify-center px-0')} aria-label="EverTrust home">{narrow ? <Mark light /> : <Logo light />}</Link>
    <nav aria-label="Main" className="flex-1 space-y-0.5 overflow-y-auto pb-3">{PRIMARY_NAV.filter(allowed).map((n) => item(n, narrow))}{SECONDARY_NAV.some(allowed) && <hr className="!my-3 border-white/12" />}{SECONDARY_NAV.filter(allowed).map((n) => item(n, narrow))}</nav>
  </>;
  const rolePicker = (c: string) => <select aria-label="Demo role" value={s.role} onChange={(e) => { setRole(e.target.value as Role); if (e.target.value === 'beneficiary') { setEstate('eleanor-whitmore'); nav('/app'); } toast(`Demo role: ${ROLES[e.target.value as Role].label}`, 'info'); }} title="Sample role" className={cx('h-9 rounded-[7px] border border-[#cbd6d0] bg-white px-2 text-[13px]', c)}>{(Object.keys(ROLES) as Role[]).map((r) => <option key={r} value={r}>{ROLES[r].label}</option>)}</select>;
  return <div className="min-h-dvh">
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-white focus:p-3">Skip to content</a>
    <aside className={cx('fixed inset-y-0 left-0 z-30 hidden flex-col bg-evergreen px-2.5 py-4 lg:flex', slim ? 'w-[68px]' : 'w-[232px]')}>{side(slim)}<button onClick={toggle} className="flex min-h-9 items-center justify-center gap-2 rounded-[7px] text-[13px] text-[#c5d8d1] hover:bg-white/8" aria-label={slim ? 'Expand sidebar' : 'Collapse sidebar'}>{slim ? <PanelLeftOpen size={17} /> : <><PanelLeftClose size={17} />Collapse</>}</button></aside>
    {mobile && <div className="fixed inset-0 z-40 lg:hidden"><button aria-label="Close menu" className="absolute inset-0 bg-ink/45" onClick={() => setMobile(false)} /><aside className="absolute inset-y-0 left-0 flex w-[270px] flex-col bg-evergreen px-2.5 py-4">{side(false)}<div className="border-t border-white/12 px-3 pt-3 text-white">{rolePicker('w-full !text-ink')}</div></aside></div>}
    <div className={slim ? 'lg:pl-[68px]' : 'lg:pl-[232px]'}>
      <header className="app-header sticky top-0 z-20 border-b bg-surface/95 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:h-[58px] sm:flex-nowrap sm:px-5 sm:py-0">
          <IconButton label="Open menu" icon={Menu} onClick={() => setMobile(true)} className="lg:hidden" />
          <select aria-label="Selected estate" value={s.estateId} onChange={(e) => pickEstate(e.target.value)} disabled={s.role === 'beneficiary'} className="order-last h-10 min-w-0 basis-full truncate rounded-[7px] border border-[#cbd6d0] bg-white px-2 text-[14px] font-medium sm:order-none sm:h-9 sm:max-w-[230px] sm:basis-auto sm:text-[13px]">{s.estates.filter((e) => s.role !== 'beneficiary' || e.id === 'eleanor-whitmore').map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
          <button onClick={() => setSearch(true)} className="ml-auto hidden h-9 w-60 items-center gap-2 rounded-[7px] border border-[#cbd6d0] bg-canvas px-3 text-[13px] text-muted hover:border-emerald md:flex"><Search size={15} />Search records<kbd className="ml-auto rounded border bg-white px-1.5 text-[11px]">⌘K</kbd></button>
          <IconButton label="Search" icon={Search} onClick={() => setSearch(true)} className="ml-auto md:hidden" />
          {rolePicker('hidden sm:block')}
          <div className="relative"><button aria-label={`Notifications: ${list.length}`} aria-expanded={bell} onClick={() => setBell((v) => !v)} className="relative inline-flex size-9 items-center justify-center rounded-[7px] text-muted hover:bg-mint"><Bell size={17} />{list.length > 0 && <span className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] font-semibold leading-4 text-white">{list.length}</span>}</button>
            {bell && <><button aria-label="Close notifications" className="fixed inset-0 z-10 cursor-default" onClick={() => setBell(false)} /><div className="rise panel fixed right-3 top-[62px] z-20 max-h-[70dvh] w-[min(380px,calc(100vw-24px))] overflow-y-auto !shadow-pop"><div className="flex items-center justify-between border-b px-4 py-3"><h2 className="text-[17px]">Notifications</h2><span className="text-xs text-muted">{s.settings.reminderDays}-day reminder window</span></div>{list.length ? <ul>{list.map((a) => <li key={a.id} className="border-b last:border-0"><Link to={a.link} onClick={() => setBell(false)} className="block px-4 py-2.5 hover:bg-mint"><span className="flex items-start justify-between gap-2"><span className="font-medium">{a.title}</span><Badge tone={severityTone(a.severity)}>{a.severity}</Badge></span><span className="text-xs text-muted">{a.detail}</span></Link></li>)}</ul> : <p className="p-5 text-muted">Nothing needs attention.</p>}</div></>}
          </div>
          <button onClick={() => setAvery(true)} className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[7px] bg-evergreen px-2.5 text-[13px] font-medium text-white hover:bg-[#0c2f29]"><Bot size={16} /><span className="sr-only sm:not-sr-only">Ask Avery</span></button>
        </div>
        <div className="flex h-8 items-center gap-1.5 overflow-hidden border-t bg-canvas px-3 text-xs text-muted sm:px-5"><nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 md:flex"><Link to="/app" className="hover:text-ink">Home</Link>{seg[0] && seg[0] !== 'app' && <><ChevronRight size={12} /><Link to={`/${seg[0]}`} className="truncate hover:text-ink">{TITLES[`/${seg[0]}`] ?? seg[0]}</Link></>}{seg[1] && <><ChevronRight size={12} /><span className="truncate text-ink">{estate?.decedent}</span></>}</nav>
          <span className="ml-auto truncate text-golddeep">Sample data · Do not enter client information{!saved && ' · Changes last until you reload'}</span><Link to="/judges" className="ml-2 whitespace-nowrap font-semibold text-emerald hover:underline">Judge Hub</Link></div>
      </header>
      <main id="main" ref={main} className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6">{money && <nav aria-label="Finances" className="no-print mb-5 flex gap-1.5 overflow-x-auto">{FINANCE_NAV.map((n) => <NavLink key={n.to} to={n.to} className={({ isActive }) => cx('whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[13px] font-medium', isActive ? 'border-evergreen bg-evergreen text-white' : 'bg-white hover:bg-mint')}>{n.label}</NavLink>)}</nav>}<Outlet /></main>
      <footer className="no-print mx-auto flex max-w-[1360px] flex-wrap items-center gap-x-5 gap-y-2 border-t px-4 py-5 text-xs text-muted sm:px-6"><span className="flex-1 basis-72">Administrative help and projections only. Legal decisions need a qualified professional.</span><button className="min-h-8 hover:text-ink hover:underline" onClick={() => setWipe(true)}>Reset sample data</button><a className="inline-flex min-h-8 items-center hover:text-ink hover:underline" href="/login">Staff sign-in</a></footer>
    </div>
    <GlobalSearch open={search} onClose={() => setSearch(false)} /><Reset open={wipe} onClose={() => setWipe(false)} />
    <Dialog side open={avery} onClose={() => setAvery(false)} title="Avery">{can(s.role, 'agents.run') ? <Avery compact onNavigate={() => setAvery(false)} /> : <div><p className="mb-3">Avery is not available to the Beneficiary role.</p><Button onClick={() => setRole('executor')}>Switch to Executor</Button></div>}</Dialog>
    <Walkthrough /><Toasts />
  </div>;
}
