import { useState } from 'react';
import { ArrowRight, Shuffle } from 'lucide-react';
import { CLAIMS, type Claim } from '@/config/claims';
import { ROLES } from '@/domain/permissions';
import { Badge, Button, Check, LinkButton, Panel } from './ui';

export const ClaimBody = ({ c }: { c: Claim }) => <div className="grid gap-x-8 gap-y-2 text-[13.5px] sm:grid-cols-2"><div><p className="font-medium">Steps</p><ol className="list-decimal pl-5">{c.steps.map((x) => <li key={x}>{x}</li>)}</ol></div><div><p className="font-medium">Expected result</p><p>{c.expected}</p><p className="mt-2 text-muted">Seeded case: {c.seed}. Role: {ROLES[c.role].label}.</p></div></div>;
export function DrawThree() {
  const [draw, setDraw] = useState<Claim[]>([]), [done, setDone] = useState<Record<string, boolean>>({});
  const go = () => { const xs = [...CLAIMS]; for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; } setDraw(xs.slice(0, 3).sort((a, b) => a.n.localeCompare(b.n))); setDone({}); }, n = draw.filter((c) => done[c.n]).length;
  return <Panel title="Draw three random claims" aside={<Button variant="primary" icon={Shuffle} onClick={go}>{draw.length ? 'Draw again' : 'Draw Three Random Claims'}</Button>}>{draw.length ? <><p className="mb-3" aria-live="polite"><strong className="font-semibold">{n} of 3 checked.</strong> {n === 3 ? 'All three claims are marked verified by you.' : 'Links open in a new tab, so this list stays here.'}</p><ul className="divide-y" data-testid="drawn">{draw.map((c) => <li key={c.n} className="py-3"><div className="mb-2 flex flex-wrap items-start gap-3"><span className="serif num text-xl text-golddeep">{c.n}</span><p className="min-w-60 flex-1 font-medium">{c.text}</p><a href={c.link} target="_blank" rel="noreferrer" className="link whitespace-nowrap">Test this feature</a></div><ClaimBody c={c} /><div className="mt-2"><Check label={`I verified claim ${c.n}`} checked={!!done[c.n]} onChange={(e) => setDone({ ...done, [c.n]: e.target.checked })} /></div></li>)}</ul></> : <p className="text-muted">Three different claims are chosen at random, each with steps and a checklist.</p>}</Panel>;
}
export function ClaimList() {
  return <ol className="panel divide-y">{CLAIMS.map((c) => <li key={c.n} id={`claim-${c.n}`} className="p-4"><div className="flex flex-wrap items-start gap-4"><span className="serif num w-8 text-2xl text-golddeep">{c.n}</span><div className="min-w-60 flex-1"><p className="text-[15px] font-medium">{c.text}</p><details className="mt-2"><summary className="link w-fit text-[13px]">Steps and expected result</summary><div className="mt-2"><ClaimBody c={c} /></div></details></div><Badge>{ROLES[c.role].label}</Badge><LinkButton to={c.link} variant="primary" small>Test this feature<ArrowRight size={14} /></LinkButton></div></li>)}</ol>;
}
