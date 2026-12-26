import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '@/store/store';
import { computeTotals, estateSlice } from '@/domain/finance';
import { usd, pct, dueLabel } from '@/domain/util';
import { refLink } from '@/ai/retrieval';
import type { RefType } from '@/domain/types';
import { Badge, cx, LinkButton } from './ui';

interface Node { id: string; type: RefType; label: string; sub: string; warn?: string }
/** Estate digital twin: live graph of people, assets, obligations, documents and tasks. */
export function Twin({ estateId }: { estateId: string }) {
  const s = useApp(), [sel, setSel] = useState<string>('');
  const { cols, edges, map } = useMemo(() => {
    const e = estateSlice(s, estateId), t = computeTotals(e.assets, e.obligations, e.beneficiaries), edges: [string, string][] = [], ids = new Set(e.documents.map((d) => d.id));
    const cols: { title: string; nodes: Node[] }[] = [
      { title: 'Documents', nodes: e.documents.map((d) => ({ id: d.id, type: 'document', label: d.title, sub: d.category, warn: d.status === 'missing' ? 'Missing' : d.status === 'received' ? 'Not reviewed' : undefined })) },
      { title: 'Assets', nodes: e.assets.map((a) => ({ id: a.id, type: 'asset', label: a.name, sub: usd(a.valueCents), warn: a.inclusion !== 'included' ? a.inclusion : a.verified ? undefined : 'Unverified' })) },
      { title: 'Obligations and tasks', nodes: [...e.obligations.map((o): Node => ({ id: o.id, type: 'obligation', label: o.name, sub: usd(o.amountCents), warn: o.verified ? undefined : 'Unverified' })), ...e.tasks.filter((x) => x.status !== 'done').map((x): Node => ({ id: x.id, type: 'task', label: x.title, sub: dueLabel(x.due), warn: x.priority === 'critical' ? 'Critical' : undefined }))] },
      { title: 'People', nodes: e.beneficiaries.map((b) => ({ id: b.id, type: 'beneficiary', label: b.name, sub: `${pct(b.shareBps)} · ${usd(t.allocations.find((a) => a.beneficiaryId === b.id)?.cents ?? 0)}`, warn: b.verified ? undefined : 'Not verified' })) },
    ];
    [...e.assets, ...e.obligations, ...e.tasks].forEach((r) => r.evidenceIds.filter((d) => ids.has(d)).forEach((d) => edges.push([d, r.id])));
    e.tasks.forEach((x) => x.dependsOn.forEach((d) => edges.push([d, x.id])));
    e.beneficiaries.forEach((b) => { if (ids.has(b.instructionDocId)) edges.push([b.instructionDocId, b.id]); e.tasks.filter((x) => x.owner === b.name || x.title.includes(b.name)).forEach((x) => edges.push([x.id, b.id])); });
    return { cols, edges, map: new Map(cols.flatMap((c) => c.nodes.map((n) => [n.id, n]))) };
  }, [s, estateId]);
  const cur = map.get(sel), linked = new Set(edges.flatMap(([a, b]) => (a === sel ? [b] : b === sel ? [a] : []))), W = 1040, cw = 226, gap = (W - cw * 4) / 3, rh = 52, H = Math.max(...cols.map((c) => c.nodes.length), 1) * rh + 34;
  const pos = new Map(cols.flatMap((c, ci) => c.nodes.map((n, i) => [n.id, { x: ci * (cw + gap), y: 34 + i * rh, ci }] as const)));
  return <div><p className="mb-3 text-muted">Select a record to see what it depends on and what supports it.</p><div className="overflow-x-auto rounded-lg border bg-canvas p-3"><svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: 880 }} className="w-full" role="group" aria-label="Relationship map">
    {cols.map((c, i) => <text key={c.title} x={i * (cw + gap)} y={16} fontSize={13} fontWeight={600} fill="#5a6a64">{c.title}</text>)}
    {edges.map(([a, b], i) => { let p = pos.get(a), q = pos.get(b); if (!p || !q) return null; const on = a === sel || b === sel; if (p.ci > q.ci) [p, q] = [q, p]; const same = p.ci === q.ci, x1 = p.x + (same ? 0 : cw), y1 = p.y + 21, x2 = q.x, y2 = q.y + 21; return <path key={i} d={same ? `M${x1} ${y1}C${x1 - 28} ${y1} ${x2 - 28} ${y2} ${x2} ${y2}` : `M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`} fill="none" stroke={on ? '#087F68' : '#c3d0c9'} strokeWidth={on ? 2.2 : 1.1} opacity={sel && !on ? 0.25 : 1} />; })}
    {cols.flatMap((c) => c.nodes).map((n) => { const p = pos.get(n.id)!, on = n.id === sel, dim = sel && !on && !linked.has(n.id); return <g key={n.id} role="button" tabIndex={0} aria-pressed={on} aria-label={`${n.label}, ${n.sub}${n.warn ? `, ${n.warn}` : ''}`} onClick={() => setSel(on ? '' : n.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(on ? '' : n.id); } }} transform={`translate(${p.x} ${p.y})`} opacity={dim ? 0.35 : 1} style={{ cursor: 'pointer' }}><title>{n.label}</title><rect width={cw} height={42} rx={7} fill={on ? '#123D35' : '#fff'} stroke={linked.has(n.id) ? '#087F68' : '#cbd6d0'} strokeWidth={linked.has(n.id) ? 2 : 1} />{n.warn && <circle cx={cw - 12} cy={12} r={4} fill="#C98A1B" />}<text x={10} y={18} fontSize={12.5} fontWeight={600} fill={on ? '#fff' : '#172522'}>{n.label.length > 30 ? `${n.label.slice(0, 29)}…` : n.label}</text><text x={10} y={33} fontSize={11.5} fill={on ? '#c5d8d1' : '#5a6a64'}>{n.sub}{n.warn ? ` · ${n.warn}` : ''}</text></g>; })}
  </svg></div>
    {cur ? <div className="rise mt-4 rounded-lg border bg-white p-4" aria-live="polite"><div className="flex flex-wrap items-center gap-2"><h3 className="text-lg">{cur.label}</h3><Badge>{cur.type}</Badge>{cur.warn && <Badge tone="warn">{cur.warn}</Badge>}<LinkButton small className="ml-auto" to={refLink(cur, estateId)}>Open record</LinkButton></div><p className="num text-muted">{cur.sub}</p><p className="mt-2 font-medium">{linked.size} connected record{linked.size === 1 ? '' : 's'}</p><ul className="mt-1 grid gap-1 sm:grid-cols-2">{[...linked].map((id) => map.get(id)).filter(Boolean).map((n) => <li key={n!.id} className="flex items-center gap-2"><span className="w-24 text-[13px] text-muted">{n!.type}</span><button className={cx('link text-left')} onClick={() => setSel(n!.id)}>{n!.label}</button><Link className="text-xs text-muted underline" to={refLink(n!, estateId)}>open</Link></li>)}</ul>{!linked.size && <p className="text-muted">Nothing is linked. Add evidence to connect this record.</p>}</div> : null}</div>;
}
