import type { ReactNode } from 'react';

const C = { ink: '#172522', muted: '#5a6a64', line: '#9fb3aa', fill: '#ffffff', mint: '#e8f2ee', green: '#123d35', gold: '#b58a46', sand: '#f7f0e3' };
export type BoxTone = 'plain' | 'mint' | 'green' | 'sand' | 'future';
export interface BoxSpec { id: string; x: number; y: number; w: number; h: number; title: string; sub?: string; tone?: BoxTone }

/** Wraps long labels by word so SVG text never leaves its box. */
const wrap = (t: string, max: number) => t.split(' ').reduce<string[]>((ls, w) => { const l = ls[ls.length - 1]; if (l && `${l} ${w}`.length <= max) ls[ls.length - 1] = `${l} ${w}`; else ls.push(w); return ls; }, []);

export function DiagramFrame({ width, height, title, desc, children }: { width: number; height: number; title: string; desc: string; children: ReactNode }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={`${title}. Scroll sideways on small screens.`}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title}. ${desc}`} style={{ width: '100%', minWidth: Math.min(width, 760), maxWidth: width, display: 'block', margin: '0 auto', fontFamily: 'var(--font-sans)' }}>
        <defs><marker id="ah" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 8 4 0 8z" fill={C.muted} /></marker></defs>
        {children}
      </svg>
    </div>
  );
}
export function Box({ b, onClick, active }: { b: BoxSpec; onClick?: () => void; active?: boolean }) {
  const tone = b.tone ?? 'plain', dark = tone === 'green', max = Math.floor((b.w - 16) / 6.6), subs = b.sub ? wrap(b.sub, Math.floor((b.w - 16) / 5.9)) : [], heads = wrap(b.title, max);
  const total = heads.length * 16 + subs.length * 14, top = b.y + (b.h - total) / 2 + 12;
  return (
    <g onClick={onClick} onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined} aria-label={onClick ? `${b.title}. ${b.sub ?? ''}` : undefined} aria-pressed={onClick ? !!active : undefined}>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={8} fill={dark ? C.green : tone === 'mint' ? C.mint : tone === 'sand' ? C.sand : C.fill} stroke={active ? C.gold : dark ? C.green : C.line} strokeWidth={active ? 2.5 : 1.2} strokeDasharray={tone === 'future' ? '5 4' : undefined} />
      {heads.map((l, i) => <text key={i} x={b.x + b.w / 2} y={top + i * 16} textAnchor="middle" fontSize={13} fontWeight={600} fill={dark ? '#fff' : C.ink}>{l}</text>)}
      {subs.map((l, i) => <text key={i} x={b.x + b.w / 2} y={top + heads.length * 16 + i * 14} textAnchor="middle" fontSize={11.5} fill={dark ? '#d4e4dd' : C.muted}>{l}</text>)}
    </g>
  );
}
export interface Edge { from: string; to: string; label?: string; dashed?: boolean; dim?: boolean }
/** Straight connector between the nearest facing sides of two boxes. */
export function Arrow({ e, boxes }: { e: Edge; boxes: BoxSpec[] }) {
  const a = boxes.find((b) => b.id === e.from), z = boxes.find((b) => b.id === e.to);
  if (!a || !z) return null;
  const ac = [a.x + a.w / 2, a.y + a.h / 2], zc = [z.x + z.w / 2, z.y + z.h / 2];
  let p: number[];
  if (z.y >= a.y + a.h || a.y >= z.y + z.h) {
    const down = z.y >= a.y + a.h, lo = Math.max(a.x, z.x) + 12, hi = Math.min(a.x + a.w, z.x + z.w) - 12, x = lo < hi ? (lo + hi) / 2 : null;
    p = [x ?? ac[0], down ? a.y + a.h : a.y, x ?? zc[0], down ? z.y : z.y + z.h];
  } else { const right = z.x > a.x, lo = Math.max(a.y, z.y) + 8, hi = Math.min(a.y + a.h, z.y + z.h) - 8, y = lo < hi ? (lo + hi) / 2 : null; p = [right ? a.x + a.w : a.x, y ?? ac[1], right ? z.x : z.x + z.w, y ?? zc[1]]; }
  const mx = (p[0] + p[2]) / 2, my = (p[1] + p[3]) / 2;
  return (
    <g opacity={e.dim ? 0.2 : 1}>
      <line x1={p[0]} y1={p[1]} x2={p[2]} y2={p[3]} stroke={C.muted} strokeWidth={1.3} strokeDasharray={e.dashed ? '5 4' : undefined} markerEnd="url(#ah)" />
      {e.label && <><rect x={mx - e.label.length * 3.1 - 4} y={my - 8} width={e.label.length * 6.2 + 8} height={16} rx={3} fill="#fff" /><text x={mx} y={my + 4} textAnchor="middle" fontSize={11} fill={C.muted}>{e.label}</text></>}
    </g>
  );
}
export interface SeqStep { from: number; to: number; text: string; reply?: boolean }
export function Sequence({ title, desc, actors, steps }: { title: string; desc: string; actors: string[]; steps: SeqStep[] }) {
  const col = 158, w = actors.length * col, h = 74 + steps.length * 46 + 16, cx = (i: number) => col * i + col / 2;
  return (
    <DiagramFrame width={w} height={h} title={title} desc={desc}>
      {actors.map((a, i) => <g key={a}><line x1={cx(i)} y1={44} x2={cx(i)} y2={h - 8} stroke={C.line} strokeDasharray="3 4" /><Box b={{ id: a, x: col * i + 8, y: 4, w: col - 16, h: 40, title: a, tone: 'mint' }} /></g>)}
      {steps.map((s, i) => {
        const y = 82 + i * 46, self = s.from === s.to, x1 = cx(s.from), x2 = cx(s.to), last = s.from === actors.length - 1;
        const label = `${i + 1}. ${s.text}`, tw = label.length * 5.9, mid = self ? x1 + (last ? -12 - tw / 2 : 34 + tw / 2) : (x1 + x2) / 2, tx = Math.max(tw / 2 + 4, Math.min(w - tw / 2 - 4, mid));
        return (
          <g key={i}>
            {self ? <path d={last ? `M${x1} ${y - 6}h-0 M${x1} ${y - 6}c-26 0 -26 18 -4 18` : `M${x1} ${y - 6}c28 0 28 18 4 18`} fill="none" stroke={C.muted} strokeWidth={1.3} markerEnd="url(#ah)" />
              : <line x1={x1} y1={y + 6} x2={x2 + (x2 > x1 ? -3 : 3)} y2={y + 6} stroke={C.muted} strokeWidth={1.3} strokeDasharray={s.reply ? '5 4' : undefined} markerEnd="url(#ah)" />}
            <rect x={tx - tw / 2 - 3} y={self ? y - 6 : y - 14} width={tw + 6} height={16} fill="#fff" opacity={0.94} />
            <text x={tx} y={self ? y + 6 : y - 2} textAnchor="middle" fontSize={11.5} fill={C.ink}>{label}</text>
          </g>
        );
      })}
    </DiagramFrame>
  );
}
