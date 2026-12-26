import { useEffect, useRef, useState } from 'react';
import { Button, Check, Dialog, Input, Notice, Select, Textarea } from '@/components/ui';
import { failure } from './App';

export interface Field { k: string; label: string; type?: 'text' | 'email' | 'date' | 'area' | 'check' | 'money' | 'percent'; required?: boolean; options?: { value: string; label: string }[]; initial?: string | boolean; hint?: string; max?: string; wide?: boolean }
export type Values = Record<string, string | boolean>;
/** Keeps what was typed when a save fails. The same request key is used until the content changes, so a retry cannot save twice. */
export function FormDialog({ open, title, submit, fields, run, onClose, danger, intro }: { open: boolean; title: string; submit: string; fields: Field[]; run(v: Record<string, string> & Values, key: string): Promise<void>; onClose(): void; danger?: boolean; intro?: string }) {
  const [v, setV] = useState<Values>({}), [error, setError] = useState(''), [busy, setBusy] = useState(false), key = useRef('');
  useEffect(() => { if (open) { setV(Object.fromEntries(fields.map((f) => [f.k, f.initial ?? (f.type === 'check' ? false : f.options?.[0]?.value ?? '')]))); setError(''); setBusy(false); key.current = crypto.randomUUID(); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: string, x: string | boolean) => { setV((o) => ({ ...o, [k]: x })); key.current = crypto.randomUUID(); }, id = 'private-form';
  const go = async () => { setBusy(true); setError(''); try { await run(v as Record<string, string> & Values, key.current); onClose(); } catch (e) { setError(failure(e)); } setBusy(false); };
  return <Dialog open={open} onClose={() => !busy && onClose()} title={title} footer={<><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" form={id} variant={danger ? 'danger' : 'primary'} disabled={busy}>{busy ? 'Saving' : submit}</Button></>}>
    {error && <div role="alert" className="mb-4"><Notice tone="bad">{error}</Notice></div>}{intro && <p className="mb-4">{intro}</p>}
    <form id={id} className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void go(); }}>{fields.map((f) => { const c = f.wide || f.type === 'area' || fields.length < 3 ? 'sm:col-span-2' : '', p = { label: f.label, value: String(v[f.k] ?? ''), required: f.required, className: c };
      return f.type === 'check' ? <div key={f.k} className="sm:col-span-2"><Check label={f.label} checked={!!v[f.k]} onChange={(e) => set(f.k, e.target.checked)} /></div> : f.options ? <Select key={f.k} {...p} options={f.options} onChange={(e) => set(f.k, e.target.value)} /> : f.type === 'area' ? <Textarea key={f.k} {...p} onChange={(e) => set(f.k, e.target.value)} />
        : <Input key={f.k} {...p} hint={f.hint} max={f.max} type={f.type === 'email' || f.type === 'date' ? f.type : 'text'} inputMode={f.type === 'money' || f.type === 'percent' ? 'decimal' : undefined} onChange={(e) => set(f.k, e.target.value)} />; })}</form></Dialog>;
}
