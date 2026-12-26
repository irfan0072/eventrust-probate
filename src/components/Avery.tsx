import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, FileSearch, Send, Trash2 } from 'lucide-react';
import { useApp, useStore } from '@/store/store';
import { SUGGESTED, type Answer } from '@/ai/orchestrator';
import { refLink } from '@/ai/retrieval';
import type { Ref, TraceStep } from '@/domain/types';
import { uid } from '@/domain/util';
import { Badge, Button, cx, TableWrap } from './ui';

export function Citations({ refs, estateId, onNavigate }: { refs: Ref[]; estateId: string; onNavigate?(): void }) {
  const nav = useNavigate(), uniq = refs.filter((r, i) => refs.findIndex((x) => x.id === r.id && x.section === r.section) === i);
  return <div className="flex flex-wrap gap-1.5">{uniq.map((r, i) => <button key={i} title={r.quote ?? 'Open this source'} onClick={() => { onNavigate?.(); nav(refLink(r, estateId)); }} className="inline-flex items-center gap-1 rounded-md border bg-canvas px-2 py-1 text-left text-xs hover:border-emerald hover:bg-mint"><FileSearch size={12} className="shrink-0 text-emerald" aria-hidden /><span className="text-muted">{r.type}</span>{r.label}</button>)}</div>;
}
export function Trace({ trace }: { trace: TraceStep[] }) {
  return <TableWrap><thead><tr>{['Module', 'Status', 'Duration', 'Records', 'Result'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead><tbody>{trace.map((t, i) => <tr key={i}><td className="td whitespace-nowrap font-medium">{t.name}</td><td className="td"><Badge tone={t.status === 'completed' ? 'good' : t.status === 'failed' ? 'bad' : 'neutral'}>{t.status}</Badge></td><td className="td num whitespace-nowrap">{t.ms.toFixed(1)} ms</td><td className="td"><span title={t.refs.join(', ')}>{t.refs.length}</span></td><td className="td min-w-56 text-[13px]">{t.result}</td></tr>)}</tbody></TableWrap>;
}
function AnswerCard({ a, estateId, onNavigate }: { a: Answer; estateId: string; onNavigate?(): void }) {
  const nav = useNavigate(), save = useStore((x) => x.saveMessage), s = useApp(), go = (to: string) => { onNavigate?.(); nav(to); };
  const keep = () => { const b = s.beneficiaries.find((x) => x.id === a.draft!.beneficiaryId)!, id = uid('msg'), t = new Date().toISOString(); if (save({ id, estateId, beneficiaryId: b.id, to: b.name, subject: a.draft!.subject, body: a.draft!.body, tone: 'Warm', status: 'draft', createdAt: t, updatedAt: t, origin: `Avery (${a.mode})` })) go(`/communications?estate=${estateId}&message=${id}`); };
  return <div className="rise space-y-3 rounded-lg border bg-white p-3.5">
    <p>{a.text}</p>
    {a.bullets.length > 0 && <ul className="list-disc space-y-1 pl-5 text-[13.5px]">{a.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>}
    {a.draft && <div className="rounded-lg bg-canvas p-3"><p className="mb-1 font-medium">{a.draft.subject}</p><p className="whitespace-pre-line text-[13.5px]">{a.draft.body}</p></div>}
    {a.refs.length > 0 && <Citations refs={a.refs} estateId={estateId} onNavigate={onNavigate} />}
    <div className="flex flex-wrap items-center gap-2">{a.draft && <Button small variant="primary" need="message.draft" onClick={keep}>Save as draft</Button>}{a.actions.map((x) => <Button key={x.label} small icon={ArrowRight} onClick={() => go(x.link)}>{x.label}</Button>)}</div>
    <details className="text-xs text-muted"><summary className="flex flex-wrap items-center gap-2"><Badge tone={a.mode === 'Live AI' ? 'info' : 'neutral'}>{a.mode}</Badge><Badge tone={a.confidence === 'high' ? 'good' : 'warn'}>{a.confidence === 'insufficient' ? 'Insufficient evidence' : `${a.confidence === 'high' ? 'Strong' : 'Partial'} evidence`}</Badge><span className="underline underline-offset-2">Show execution trace</span></summary><div className="mt-2"><Trace trace={a.trace} /></div></details>
  </div>;
}
export function Avery({ compact, onNavigate }: { compact?: boolean; onNavigate?(): void }) {
  const s = useApp(), { ask, clearChat, chat, toast } = useStore(), [q, setQ] = useState(''), [busy, setBusy] = useState(false), end = useRef<HTMLDivElement>(null);
  const estate = s.estates.find((e) => e.id === s.estateId)!, turns = chat.filter((c) => c.estateId === s.estateId);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [turns.length]);
  const go = async (text: string) => { if (!text.trim() || busy) return; setBusy(true); setQ(''); try { await ask(s.estateId, text.trim().slice(0, 600)); } catch (e) { toast(e instanceof Error ? e.message : 'Avery could not answer.', 'error'); } setBusy(false); };
  return <div className={cx('flex flex-col', compact ? 'min-h-full' : 'min-h-[440px]')}>
    <div className="mb-3 flex items-center justify-between gap-2"><p className="text-[13px] text-muted">Answering from the {estate.name} only.</p>{turns.length > 0 && <Button small variant="ghost" icon={Trash2} onClick={clearChat}>Clear conversation</Button>}</div>
    <div className="flex-1 space-y-4">{turns.map((t) => <div key={t.id} className="space-y-2"><p className="ml-auto w-fit max-w-[85%] rounded-lg bg-evergreen px-3.5 py-2 text-white">{t.question}</p><AnswerCard a={t.answer} estateId={t.estateId} onNavigate={onNavigate} /></div>)}
      {!turns.length && <p className="serif text-lg">Ask about this estate. Every answer links to its source.</p>}
      <div className="flex flex-wrap gap-1.5">{(turns.length ? SUGGESTED.filter((x) => !turns.some((t) => t.question === x)).slice(0, 3) : SUGGESTED).map((x) => <button key={x} onClick={() => go(x)} className="rounded-full border border-[#cbd6d0] bg-white px-3 py-1.5 text-[13px] hover:border-emerald hover:bg-mint">{x}</button>)}</div>
      <div ref={end} /></div>
    <form className="sticky bottom-0 mt-4 flex gap-2 bg-surface pt-2" onSubmit={(e) => { e.preventDefault(); go(q); }}><input aria-label="Ask Avery" className="field" placeholder="Ask about this estate" value={q} maxLength={600} onChange={(e) => setQ(e.target.value)} /><Button type="submit" variant="primary" icon={Send} disabled={busy || !q.trim()}>Ask</Button></form>
  </div>;
}
