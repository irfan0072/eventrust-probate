import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useStore } from '@/store/store';
import { Button, Meter } from './ui';

const E = 'eleanor-whitmore';
export const STEPS = [
  { title: "Open Eleanor's estate", text: 'Read the estate value, readiness and next action.', link: `/cases/${E}?as=executor` },
  { title: 'Run the estate review', text: 'Select Run estate review. Six agents check the live records.', link: `/assistant?as=executor&estate=${E}&tab=review` },
  { title: 'Inspect the conflicting valuation', text: 'The appraisal says $850,000. The inventory draft says $815,000. Select Compare to see both sources, then close the panel.', link: `/assets?estate=${E}` },
  { title: 'Simulate a $75,000 reduction', text: 'The scenario is loaded. The original record does not change.', link: `/distributions?estate=${E}&tab=simulator&preset=property&amount=7500000` },
  { title: 'Inspect the revised allocations', text: 'Compare baseline and simulated amounts for each beneficiary.', link: `/distributions?estate=${E}&tab=simulator&preset=property&amount=7500000#comparison` },
  { title: 'Generate a beneficiary update', text: 'Select Generate draft, edit it, then submit it for review.', link: `/communications?estate=${E}&compose=ew-olivia` },
  { title: 'Inspect the audit history', text: 'Your review, drafts and changes are listed with before and after values.', link: `/audit?estate=${E}` },
];
export const useWalkthrough = () => { const set = useStore((x) => x.setWalkthrough), nav = useNavigate(); return () => { set(0); nav(STEPS[0].link); }; };
export function Walkthrough() {
  const n = useStore((x) => x.walkthrough), set = useStore((x) => x.setWalkthrough), nav = useNavigate();
  if (n == null) return null;
  const s = STEPS[n], go = (i: number) => { if (i >= STEPS.length) { set(null); nav('/judges'); return; } set(i); nav(STEPS[i].link); };
  return <div role="region" aria-label="Guided walkthrough" className="no-print rise fixed bottom-3 right-3 z-30 w-[min(370px,calc(100vw-24px))] rounded-xl border border-[#e4d2ae] bg-white p-4 shadow-pop"><div className="mb-2 flex items-center justify-between text-xs text-muted"><span>Step {n + 1} of {STEPS.length}</span><button className="link -my-2 px-2 py-2" onClick={() => set(null)}>Exit</button></div><Meter value={((n + 1) / STEPS.length) * 100} label="Walkthrough progress" /><h2 className="mt-3 text-lg">{s.title}</h2><p className="mt-1 text-[13.5px] text-muted">{s.text}</p><div className="mt-3 flex gap-2"><Button small icon={ArrowLeft} disabled={!n} onClick={() => go(n - 1)}>Back</Button><Button small variant="ghost" onClick={() => go(n + 1)}>Skip</Button><Button small variant="primary" className="ml-auto" onClick={() => go(n + 1)}>{n === STEPS.length - 1 ? 'Finish' : 'Next'}<ArrowRight size={14} /></Button></div></div>;
}
