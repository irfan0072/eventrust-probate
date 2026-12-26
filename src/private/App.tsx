import { Component, createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BrowserRouter, Link, NavLink, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { LogOut, X } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { Button, cx, Empty, LinkButton, Notice } from '@/components/ui';
import { api, ApiFailure, onSessionEnd, type Me, type OrgView } from './api';
import { config } from './config';
import { setZoneClock } from '@/domain/util';

const Auth = { Login: lazy(() => import('./AuthPages').then((m) => ({ default: m.Login }))), Register: lazy(() => import('./AuthPages').then((m) => ({ default: m.Register }))), Invite: lazy(() => import('./AuthPages').then((m) => ({ default: m.Invite }))), Action: lazy(() => import('./AuthPages').then((m) => ({ default: m.AccountAction }))), Reset: lazy(() => import('./AuthPages').then((m) => ({ default: m.Reset }))) };
const OrgHome = lazy(() => import('./Org').then((m) => ({ default: m.OrgHome }))), Members = lazy(() => import('./Org').then((m) => ({ default: m.Members }))), Settings = lazy(() => import('./Org').then((m) => ({ default: m.SettingsPage }))), Activity = lazy(() => import('./Org').then((m) => ({ default: m.Activity }))), Estate = lazy(() => import('./Estate'));

interface Shell { me: Me; reload(): Promise<void>; toast(text: string, bad?: boolean): void }
const ShellContext = createContext<Shell | null>(null);
export const useShell = () => useContext(ShellContext)!;
export const OrgContext = createContext<OrgView | null>(null);
export const useOrg = () => useContext(OrgContext)!;
export const failure = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.');
export const Loading = () => <div role="status" aria-label="Loading" className="animate-pulse space-y-4"><div className="h-8 w-56 rounded bg-[#e3e9e5]" /><div className="h-40 rounded-xl bg-[#e9eeea]" /></div>;
/** Loads from the server and keeps the result in memory only. */
export function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState<Error | null>(null), seq = useRef(0);
  const reload = useCallback(async () => { const n = ++seq.current; try { const d = await api<T>('GET', path); if (n === seq.current) { setData(d); setError(null); } } catch (e) { if (n === seq.current) { setError(e as Error); if (e instanceof ApiFailure && [401, 403, 404].includes(e.status)) setData(null); } } }, [path]);
  useEffect(() => { setData(null); setError(null); void reload(); return () => { seq.current++; }; }, [reload]);
  return { data, error, reload };
}
export function Problem({ error, retry }: { error: Error; retry?(): void }) {
  const denied = error instanceof ApiFailure && (error.status === 403 || error.status === 404);
  return <div className="panel mx-auto mt-8 max-w-xl"><Empty page title={denied ? 'You do not have access to this' : 'This could not be loaded'} action={<>{!denied && retry && <Button variant="primary" onClick={retry}>Try again</Button>}<LinkButton to="/workspace">Go to workspace</LinkButton></>}>{denied ? 'Ask your administrator if you need it.' : error.message}</Empty></div>;
}
export const AuthFrame = ({ title, children, foot }: { title: string; children: ReactNode; foot?: ReactNode }) => { useEffect(() => { document.title = `${title} · EverTrust`; }, [title]); return <main className="flex min-h-dvh flex-col items-center px-4 py-10 sm:justify-center"><a href="/" aria-label="EverTrust home" className="mb-6"><Logo /></a><div className="panel w-full max-w-md p-6"><h1 className="mb-4 text-2xl">{title}</h1>{children}</div>{foot && <div className="mt-4 text-center text-[13px] text-muted">{foot}</div>}</main>; };
const Disabled = () => <AuthFrame title="Private workspace is not available here" foot={<a className="link" href="/">Return to EverTrust</a>}><p className="text-muted">This site runs the public demonstration only. Do not enter client information.</p><div className="mt-5"><a className="link" href="/app">Open the demo</a></div></AuthFrame>;
class Boundary extends Component<{ children: ReactNode }, { bad: boolean }> { state = { bad: false }; static getDerivedStateFromError() { return { bad: true }; } render() { return this.state.bad ? <AuthFrame title="This page could not be shown"><Button variant="primary" onClick={() => location.reload()}>Reload page</Button></AuthFrame> : this.props.children; } }

const IDLE_MS = 30 * 60_000;
function Private() {
  const [me, setMe] = useState<Me | null>(null), [error, setError] = useState<Error | null>(null), [toasts, setToasts] = useState<{ id: number; text: string; bad?: boolean }[]>([]), nav = useNavigate(), channel = useMemo(() => new BroadcastChannel('evertrust-session'), []), n = useRef(0);
  const reload = useCallback(async () => { try { setMe(await api<Me>('GET', 'me')); setError(null); } catch (e) { setError(e as Error); } }, []);
  const toast = useCallback((text: string, bad?: boolean) => { const id = ++n.current; setToasts((l) => [...l.slice(-2), { id, text, bad }]); setTimeout(() => setToasts((l) => l.filter((x) => x.id !== id)), 6000); }, []);
  // Dropping `me` unmounts every private screen, so nothing sensitive stays in memory or on the page.
  // The first reason stays: an ended session clears its cookie, so the next request only reports that nobody is signed in.
  const left = useRef(false);
  const leave = useCallback((why: string) => { if (left.current && (!why || why === 'signin')) return; left.current = true; setMe(null); document.title = 'EverTrust'; nav(`/login${why ? `?reason=${why}` : ''}`, { replace: true }); }, [nav]);
  useEffect(() => { onSessionEnd((c) => leave(c === 'signed_out' ? 'signin' : 'ended')); channel.onmessage = () => leave(''); void reload(); const shown = (e: PageTransitionEvent) => { if (e.persisted) location.reload(); }; addEventListener('pageshow', shown); return () => { onSessionEnd(() => undefined); channel.onmessage = null; removeEventListener('pageshow', shown); }; }, [channel, leave, reload]);
  const out = useCallback(async (why = '') => { try { await api('DELETE', 'session'); } catch { toast('Sign-out could not reach the server. Close this browser to be safe.', true); } channel.postMessage('out'); leave(why); }, [channel, leave, toast]);
  useEffect(() => { let t = 0; const reset = () => { clearTimeout(t); t = window.setTimeout(() => void out('idle'), IDLE_MS); }; const ev = ['pointerdown', 'keydown']; ev.forEach((x) => addEventListener(x, reset)); reset(); return () => { clearTimeout(t); ev.forEach((x) => removeEventListener(x, reset)); }; }, [out]);
  if (error && !(error instanceof ApiFailure && error.status === 401)) return <main className="p-4"><Problem error={error} retry={() => void reload()} /></main>;
  if (!me) return <main className="mx-auto max-w-5xl p-6"><Loading /></main>;
  return <ShellContext.Provider value={{ me, reload, toast }}>
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-white focus:p-3">Skip to content</a>
    <Outlet context={{ out }} />
    <div aria-live="polite" className="fixed bottom-4 left-1/2 z-[60] flex w-[min(92vw,460px)] -translate-x-1/2 flex-col gap-2">{toasts.map((t) => <div key={t.id} className={cx('rise flex items-center gap-3 rounded-lg px-4 py-3 text-[13.5px] text-white shadow-pop', t.bad ? 'bg-danger' : 'bg-evergreen')}><span className="flex-1">{t.text}</span><button aria-label="Dismiss" onClick={() => setToasts((l) => l.filter((x) => x.id !== t.id))}><X size={15} /></button></div>)}</div>
    <SignOutSlot out={() => void out()} />
  </ShellContext.Provider>;
}
const SignOutSlot = ({ out }: { out(): void }) => { useEffect(() => { signOut = out; }, [out]); return null; };
let signOut: () => void = () => undefined;
function Bar({ org, nav }: { org?: string; nav?: ReactNode }) {
  const { me } = useShell(), go = useNavigate();
  return <header className="app-header sticky top-0 z-20 bg-evergreen text-white"><div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2"><Link to="/workspace" aria-label="Workspace home"><Logo light /></Link>
    {me.orgs.length > 1 && <select aria-label="Organization" className="h-9 max-w-[200px] rounded-[7px] bg-white px-2 text-[13px] text-ink" value={org ?? ''} onChange={(e) => go(`/workspace/${e.target.value}`)}>{!org && <option value="">Choose organization</option>}{me.orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>}
    <button onClick={() => signOut()} className="ml-auto inline-flex min-h-9 items-center gap-2 rounded-[7px] px-3 text-[13.5px] hover:bg-white/12"><LogOut size={16} aria-hidden />Sign out</button></div>{nav && <nav aria-label="Workspace" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3">{nav}</nav>}</header>;
}
function Home() {
  const { me } = useShell(), go = useNavigate(), one = me.orgs.length === 1 ? me.orgs[0].id : null;
  useEffect(() => { document.title = 'Workspace · EverTrust'; if (one) go(`/workspace/${one}`, { replace: true }); }, [one, go]);
  return <><Bar /><main id="main" className="mx-auto max-w-3xl p-4 sm:p-6">{me.orgs.length ? <><h1 className="mb-4 text-[26px]">Choose an organization</h1><ul className="space-y-2">{me.orgs.map((o) => <li key={o.id}><Link className="panel block p-4 font-medium hover:border-emerald" to={`/workspace/${o.id}`}>{o.name}<span className="ml-2 text-[13px] font-normal text-muted">{o.role}</span></Link></li>)}</ul></> : <div className="panel"><Empty title="You have no workspace yet">Access is by invitation. Open the link your organization sent to {me.user.email}.</Empty></div>}</main></>;
}
const tab = ({ isActive }: { isActive: boolean }) => cx('whitespace-nowrap border-b-2 px-3 py-2.5 text-[13.5px]', isActive ? 'border-white font-medium text-white' : 'border-transparent text-[#c5d8d1] hover:text-white');
function OrgShell() {
  const { org = '' } = useParams(), { data, error, reload } = useLoad<OrgView>(`orgs/${org}`), base = `/workspace/${org}`;
  if (data) setZoneClock(data.timeZone);
  const staff = data?.permissions.includes('estate.view'), admin = data?.permissions.includes('org.members');
  return <><Bar org={org} nav={data && (staff || admin) ? <>{staff && <NavLink to={base} end={false} className={tab}>Estates</NavLink>}{admin && <><NavLink to={base} end className={tab}>Members</NavLink><NavLink to={`${base}/activity`} className={tab}>Activity</NavLink><NavLink to={`${base}/settings`} className={tab}>Settings</NavLink></>}</> : undefined} />
    <main id="main" className="mx-auto max-w-6xl p-4 sm:p-6">{error ? (error instanceof ApiFailure && error.code === 'mfa_required' ? <div className="panel mx-auto mt-8 max-w-xl"><Empty title="Add a second sign-in step" action={<LinkButton variant="primary" to="/login?enroll=1">Set up now</LinkButton>}>Attorneys and administrators need a code from their phone each time they sign in.</Empty></div> : <Problem error={error} retry={() => void reload()} />) : data ? <OrgContext.Provider value={data}><Suspense fallback={<Loading />}><Outlet /></Suspense></OrgContext.Provider> : <Loading />}</main></>;
}
const OrgIndex = () => (useOrg().permissions.includes('org.members') ? <Members /> : <OrgHome />);
/** A new organization or estate gets new components, so no state carries across. */
const KeyedOrg = () => <OrgShell key={useParams().org} />;
const KeyedEstate = () => <Estate key={useParams().estate} />;
const Missing = () => { const l = useLocation(); return <AuthFrame title="Page not found"><p className="text-muted">There is no page at {l.pathname}.</p><div className="mt-4"><LinkButton to="/workspace">Go to workspace</LinkButton></div></AuthFrame>; };
export default function App() {
  if (!config) return <Disabled />;
  return <Boundary><BrowserRouter><Suspense fallback={<main className="mx-auto max-w-md p-10"><Loading /></main>}><Routes>
    <Route path="/login" element={<Auth.Login />} /><Route path="/register" element={<Auth.Register />} /><Route path="/invite" element={<Auth.Invite />} /><Route path="/account/reset" element={<Auth.Reset />} /><Route path="/account/action" element={<Auth.Action />} />
    <Route path="/workspace" element={<Private />}><Route index element={<Home />} /><Route path=":org" element={<KeyedOrg />}><Route index element={<OrgIndex />} /><Route path="activity" element={<Activity />} /><Route path="settings" element={<Settings />} /><Route path="estates/:estate" element={<KeyedEstate />} /><Route path="estates/:estate/:section" element={<KeyedEstate />} /></Route></Route>
    <Route path="*" element={<Missing />} />
  </Routes></Suspense></BrowserRouter></Boundary>;
}
export const Err = ({ children }: { children: ReactNode }) => (children ? <div role="alert" className="mb-4"><Notice tone="bad">{children}</Notice></div> : null);
