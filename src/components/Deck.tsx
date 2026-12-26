import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Printer } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Logo } from '@/components/Logo';
import { Button, cx, IconButton } from '@/components/ui';

export interface Slide { title: string; body: ReactNode; dark?: boolean }
const Frame = ({ s, i, n, name, className }: { s: Slide; i: number; n: number; name: string; className?: string }) => (
  <section aria-label={`Slide ${i + 1} of ${n}: ${s.title}`} className={cx('flex min-h-[540px] flex-col rounded-xl border px-6 py-7 sm:px-12 sm:py-10', s.dark ? 'border-evergreen bg-evergreen text-white' : 'bg-surface', className)}>
    <div className="flex flex-1 flex-col justify-center">{s.body}</div>
    <footer className={cx('mt-8 flex items-center justify-between text-xs', s.dark ? 'text-[#c5d8d0]' : 'text-muted')}><Logo light={s.dark} /><span>{name}, {i + 1} of {n}</span></footer>
  </section>
);
/** Shared deck. `?slide=3` opens a slide, arrow keys move, and printing renders every slide on its own page. */
export default function Deck({ name, slides }: { name: string; slides: Slide[] }) {
  const [params, setParams] = useSearchParams(), box = useRef<HTMLDivElement>(null), n = slides.length;
  const raw = Number(params.get('slide') ?? 1), i = Number.isFinite(raw) ? Math.min(n, Math.max(1, Math.trunc(raw))) - 1 : 0;
  const go = useCallback((k: number) => setParams((p) => { const q = new URLSearchParams(p); q.set('slide', String(Math.min(n, Math.max(1, k + 1)))); return q; }, { replace: true, preventScrollReset: true }), [n, setParams]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input,textarea,select,dialog')) return;
      const k = { ArrowRight: i + 1, PageDown: i + 1, ArrowLeft: i - 1, PageUp: i - 1, Home: 0, End: n - 1 }[e.key];
      if (k != null) { e.preventDefault(); go(k); }
    };
    window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on);
  }, [i, n, go]);
  return (
    <>
      <div ref={box} className="print:hidden [&:fullscreen]:flex [&:fullscreen]:flex-col [&:fullscreen]:justify-center [&:fullscreen]:overflow-y-auto [&:fullscreen]:bg-canvas [&:fullscreen]:p-6">
        <div key={i} className="rise"><Frame s={slides[i]} i={i} n={n} name={name} /></div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2"><Button icon={ChevronLeft} disabled={i === 0} onClick={() => go(i - 1)}>Previous</Button><Button variant="primary" disabled={i === n - 1} onClick={() => go(i + 1)}>Next<ChevronRight size={16} aria-hidden /></Button></div>
          <nav aria-label="Slides" className="flex">{slides.map((s, k) => <button key={s.title} type="button" title={s.title} aria-label={`Slide ${k + 1}: ${s.title}`} aria-current={k === i ? 'step' : undefined} onClick={() => go(k)} className="grid h-8 w-6 place-items-center"><span className={cx('h-2 rounded-full transition-all', k === i ? 'w-5 bg-emerald' : 'w-2 bg-[#b9c8c1]')} /></button>)}</nav>
          <div className="flex items-center gap-1"><span className="num mr-1 text-muted" aria-live="polite">{i + 1} of {n}</span><IconButton label="Full screen" icon={Maximize2} onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void box.current?.requestFullscreen?.().catch(() => undefined); }} /><IconButton label="Print or save as PDF" icon={Printer} onClick={() => window.print()} /></div>
        </div>
        <p className="mt-2 text-xs text-muted">Use the left and right arrow keys to move between slides.</p>
      </div>
      <div className="hidden print:block" aria-hidden>{slides.map((s, k) => <Frame key={s.title} s={s} i={k} n={n} name={name} className="slide-print [print-color-adjust:exact] [-webkit-print-color-adjust:exact]" />)}</div>
    </>
  );
}
/* Slide building blocks shared by both decks. */
export const H = ({ children, big }: { children: ReactNode; big?: boolean }) => <h2 className={cx('max-w-[24ch]', big ? 'text-[38px] sm:text-[56px]' : 'text-[30px] sm:text-[40px]')}>{children}</h2>;
export const Lead = ({ children, light }: { children: ReactNode; light?: boolean }) => <p className={cx('mt-4 max-w-[60ch] text-[17px] leading-relaxed', light ? 'text-[#d4e4dd]' : 'text-muted')}>{children}</p>;
export const Cols = ({ items, n = 3 }: { items: [string, ReactNode][]; n?: 2 | 3 | 4 }) => <dl className={cx('mt-8 grid gap-x-8 gap-y-6', { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' }[n])}>{items.map(([a, b]) => <div key={a} className="border-t-2 border-gold pt-3"><dt className="serif text-[19px]">{a}</dt><dd className="mt-1 text-[15px] opacity-80">{b}</dd></div>)}</dl>;
export const Figure = ({ value, label }: { value: string; label: string }) => <div><div className="serif num text-[34px] leading-none sm:text-[42px]">{value}</div><div className="mt-2 opacity-75">{label}</div></div>;
export const Flow = ({ steps }: { steps: string[] }) => <ol className="mt-8 grid gap-2 sm:grid-flow-col sm:auto-cols-fr">{steps.map((s, i) => <li key={s} className="rounded-lg bg-mint px-3 py-3 text-ink"><span className="serif mr-2 text-lg text-emerald">{i + 1}</span>{s}</li>)}</ol>;
