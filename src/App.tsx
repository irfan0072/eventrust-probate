import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppLayout, Toasts } from './components/Layout';
import { useStore } from './store/store';
import type { Role } from './domain/types';
import { DemoPermissions } from './components/Gate';
import { Button, Empty, LinkButton } from './components/ui';
import Landing from './pages/Landing';
import Dashboard from './pages/Dashboard';

const P = {
  Cases: lazy(() => import('./pages/Cases')), Workspace: lazy(() => import('./pages/Workspace')), Assets: lazy(() => import('./pages/Assets')), Beneficiaries: lazy(() => import('./pages/Beneficiaries')),
  Distributions: lazy(() => import('./pages/Distributions')), Documents: lazy(() => import('./pages/Documents')), Timeline: lazy(() => import('./pages/Timeline')), Communications: lazy(() => import('./pages/Communications')),
  Assistant: lazy(() => import('./pages/Assistant')), Admin: lazy(() => import('./pages/Admin')), Features: lazy(() => import('./pages/Features')), Prompt: lazy(() => import('./pages/Prompt')), Docs: lazy(() => import('./pages/Docs')),
  Presentation: lazy(() => import('./pages/Presentation')), PitchDeck: lazy(() => import('./pages/PitchDeck')), Architecture: lazy(() => import('./pages/Architecture')), Data: lazy(() => import('./pages/DataGov')), Security: lazy(() => import('./pages/Security')),
  Audit: lazy(() => import('./pages/Audit')), Judges: lazy(() => import('./pages/Judges')), Project: lazy(() => import('./pages/Project')),
};

class Boundary extends Component<{ children: ReactNode; k: string }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidUpdate(p: { k: string }) { if (p.k !== this.props.k && this.state.err) this.setState({ err: null }); }
  render() { return this.state.err ? <div className="panel mx-auto mt-10 max-w-xl"><Empty page title="This page could not be shown" action={<><Button variant="primary" onClick={() => location.reload()}>Reload page</Button><LinkButton to="/app">Go to overview</LinkButton></>}>{this.state.err.message}. Your saved records were not changed.</Empty></div> : this.props.children; }
}
const Loading = () => <div role="status" aria-label="Loading" className="animate-pulse space-y-4"><div className="h-8 w-56 rounded bg-[#e3e9e5]" /><div className="h-32 rounded-xl bg-[#e9eeea]" /><div className="h-64 rounded-xl bg-[#e9eeea]" /></div>;
function Demo({ role, to }: { role: Role; to: string }) {
  const setRole = useStore((x) => x.setRole), setEstate = useStore((x) => x.setEstate);
  useEffect(() => { setRole(role); if (role === 'executor') setEstate('eleanor-whitmore'); }, [role, setRole, setEstate]);
  return <Navigate to={to} replace />;
}
const NotFound = () => <div className="panel mx-auto mt-10 max-w-xl"><Empty page title="Page not found" action={<><LinkButton variant="primary" to="/app">Go to overview</LinkButton><LinkButton to="/judges">Open Judge Hub</LinkButton></>}>Check the address, or find the page in the Judge Hub.</Empty></div>;
function Pages() {
  const loc = useLocation();
  return <Boundary k={loc.pathname}><Suspense fallback={<Loading />}><Routes>
    <Route path="/" element={<><Landing /><Toasts /></>} />
    <Route path="/demo-user" element={<Demo role="executor" to="/app" />} /><Route path="/demo-admin" element={<Demo role="admin" to="/admin" />} />
    <Route element={<AppLayout />}>
      <Route path="/app" element={<Dashboard />} /><Route path="/cases" element={<P.Cases />} /><Route path="/cases/:id" element={<P.Workspace />} /><Route path="/assets" element={<P.Assets />} />
      <Route path="/beneficiaries" element={<P.Beneficiaries />} /><Route path="/distributions" element={<P.Distributions />} /><Route path="/documents" element={<P.Documents />} /><Route path="/timeline" element={<P.Timeline />} />
      <Route path="/communications" element={<P.Communications />} /><Route path="/assistant" element={<P.Assistant />} /><Route path="/admin" element={<P.Admin />} /><Route path="/features" element={<P.Features />} />
      <Route path="/prompt" element={<P.Prompt />} /><Route path="/docs" element={<P.Docs />} /><Route path="/documentation" element={<P.Docs />} /><Route path="/presentation" element={<P.Presentation />} /><Route path="/pitchdeck" element={<P.PitchDeck />} />
      <Route path="/architecture" element={<P.Architecture />} /><Route path="/data" element={<P.Data />} /><Route path="/security" element={<P.Security />} /><Route path="/audit" element={<P.Audit />} /><Route path="/judges" element={<P.Judges />} /><Route path="/project" element={<P.Project />} />
      <Route path="*" element={<NotFound />} />
    </Route>
  </Routes></Suspense></Boundary>;
}
export default function App() { return <BrowserRouter><DemoPermissions><Pages /></DemoPermissions></BrowserRouter>; }
