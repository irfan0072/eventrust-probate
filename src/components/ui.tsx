import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { AlertTriangle, CheckCircle2, CircleAlert, Info, Lock, X, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Action } from '@/domain/permissions';
import { can, ROLES } from '@/domain/permissions';
import { useStore } from '@/store/store';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';
const V: Record<Variant, string> = {
  primary: 'bg-evergreen text-white hover:bg-[#0c2f29] border-evergreen', secondary: 'bg-white text-ink hover:bg-mint border-[#cbd6d0]',
  ghost: 'bg-transparent text-emerald hover:bg-mint border-transparent', danger: 'bg-white text-danger hover:bg-dangerbg border-[#e3c3bc]', gold: 'bg-sand text-golddeep hover:bg-[#f0e4cd] border-[#e4d2ae]',
};
const btn = (v: Variant, small?: boolean) => cx('inline-flex items-center justify-center gap-1.5 rounded-[7px] border font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-center', small ? 'px-2.5 py-1 text-[13px] min-h-8' : 'px-3.5 py-2 text-sm min-h-[38px]', V[v]);

/** `need` ties a control to the central permission map: without it the control is disabled and says why. */
export function Button({ variant = 'secondary', small, icon: Icon, need, className, children, disabled, title, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; small?: boolean; icon?: LucideIcon; need?: Action }) {
  const role = useStore((x) => x.s.role), blocked = need ? !can(role, need) : false;
  return <button type="button" {...p} disabled={disabled || blocked} title={blocked ? `Not available to the ${ROLES[role].label} role` : title} className={cx(btn(variant, small), className)}>{Icon && <Icon size={small ? 14 : 16} aria-hidden />}{children}</button>;
}
export function LinkButton({ to, variant = 'secondary', small, icon: Icon, children, className, onClick }: { to: string; variant?: Variant; small?: boolean; icon?: LucideIcon; children: ReactNode; className?: string; onClick?: () => void }) {
  return <Link to={to} onClick={onClick} className={cx(btn(variant, small), className)}>{Icon && <Icon size={small ? 14 : 16} aria-hidden />}{children}</Link>;
}
export function IconButton({ label, icon: Icon, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: LucideIcon }) {
  return <button type="button" aria-label={label} title={label} {...p} className={cx('inline-flex size-9 items-center justify-center rounded-[7px] text-muted hover:bg-mint hover:text-ink disabled:opacity-40', className)}><Icon size={17} aria-hidden /></button>;
}
export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div className="min-w-0"><h1 className="text-[28px]">{title}</h1>{sub && <p className="mt-1 max-w-[70ch] text-muted">{sub}</p>}</div>{actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}</div>;
}
export function Panel({ title, aside, children, className, pad = true, id }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; pad?: boolean; id?: string }) {
  return <section id={id} className={cx('panel min-w-0', className)}>{title && <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"><h2 className="text-[17px]">{title}</h2>{aside}</div>}<div className={pad ? 'p-4' : ''}>{children}</div></section>;
}
export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'neutral' | 'gold';
const T: Record<Tone, string> = { good: 'bg-mint text-[#0a5c4c]', warn: 'bg-sand text-golddeep', gold: 'bg-sand text-golddeep', bad: 'bg-dangerbg text-danger', info: 'bg-[#eaf0f6] text-[#2c4f77]', neutral: 'bg-[#eef1ee] text-[#4b5a54]' };
export const Badge = ({ tone = 'neutral', children, icon: Icon }: { tone?: Tone; children: ReactNode; icon?: LucideIcon }) => <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', T[tone])}>{Icon && <Icon size={12} aria-hidden />}{children}</span>;
export const severityTone = (s: string): Tone => (s === 'critical' ? 'bad' : s === 'warning' || s === 'high' ? 'warn' : s === 'info' ? 'info' : 'neutral');
export function Notice({ tone = 'info', title, children, action }: { tone?: Tone; title?: string; children?: ReactNode; action?: ReactNode }) {
  const I = tone === 'good' ? CheckCircle2 : tone === 'bad' ? CircleAlert : tone === 'warn' || tone === 'gold' ? AlertTriangle : Info;
  return <div className={cx('flex flex-wrap items-start gap-2.5 rounded-lg px-3.5 py-3 sm:flex-nowrap', T[tone])}><I size={17} className="mt-0.5 shrink-0" aria-hidden /><div className="min-w-0 flex-1 basis-[calc(100%-32px)] text-[13.5px] sm:basis-0">{title && <strong className="block font-semibold">{title}</strong>}{children}</div>{action}</div>;
}
export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => <div className="px-6 py-10 text-center"><p className="serif text-lg">{title}</p>{children && <p className="mx-auto mt-1 max-w-md text-muted">{children}</p>}{action && <div className="mt-4 flex justify-center gap-2">{action}</div>}</div>;

export function Input({ label, hint, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return <div className={className}><label htmlFor={id} className="label">{label}</label><input id={id} aria-describedby={hint ? `${id}-h` : undefined} {...p} className="field" />{hint && <p id={`${id}-h`} className="mt-1 text-xs text-muted">{hint}</p>}</div>;
}
export function Select({ label, options, className, hideLabel, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hideLabel?: boolean; options: readonly (string | { value: string; label: string })[] }) {
  const id = useId();
  return <div className={className}><label htmlFor={id} className={hideLabel ? 'sr-only' : 'label'}>{label}</label><select id={id} {...p} className="field">{options.map((o) => (typeof o === 'string' ? <option key={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}</select></div>;
}
export function Textarea({ label, className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  const id = useId();
  return <div className={className}><label htmlFor={id} className="label">{label}</label><textarea id={id} rows={4} {...p} className="field leading-relaxed" /></div>;
}
export const Check = ({ label, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) => <label className="flex min-h-8 items-center gap-2"><input type="checkbox" {...p} className="size-4 accent-emerald" /><span>{label}</span></label>;

/** Native modal dialog: focus trap, Escape and focus return come from the browser. `side` renders it as a drawer. */
export function Dialog({ open, onClose, title, children, footer, wide, side }: { open: boolean; onClose(): void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean; side?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), tid = useId();
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return <dialog ref={ref} aria-labelledby={tid} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => e.target === ref.current && onClose()}
    className={side ? 'fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-[520px] bg-surface p-0 shadow-pop' : cx('m-auto w-[calc(100%-24px)] rounded-xl bg-surface p-0 shadow-pop', wide ? 'max-w-3xl' : 'max-w-lg')}>
    {open && <div className={cx('flex flex-col', side ? 'h-full' : 'max-h-[88dvh]')}><div className="flex items-center justify-between border-b px-5 py-3.5"><h2 id={tid} className="text-xl">{title}</h2><IconButton label="Close" icon={X} onClick={onClose} /></div><div className="flex-1 overflow-y-auto p-5">{children}</div>{footer && <div className="flex flex-wrap justify-end gap-2 border-t bg-canvas px-5 py-3">{footer}</div>}</div>}
  </dialog>;
}
export function Confirm({ open, title, children, confirm = 'Confirm', danger, onConfirm, onClose }: { open: boolean; title: string; children: ReactNode; confirm?: string; danger?: boolean; onConfirm(): void; onClose(): void }) {
  return <Dialog open={open} onClose={onClose} title={title} footer={<><Button onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} onClick={() => { onConfirm(); onClose(); }}>{confirm}</Button></>}>{children}</Dialog>;
}
export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange(v: T): void; label: string }) {
  return <div role="tablist" aria-label={label} className="no-print mb-4 flex gap-1 overflow-x-auto border-b" onKeyDown={(e) => { const i = tabs.findIndex((t) => t.id === value), n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1; if (n >= 0 && n < tabs.length) { onChange(tabs[n].id); (e.currentTarget.children[n] as HTMLElement).focus(); } }}>
    {tabs.map((t) => <button key={t.id} role="tab" type="button" aria-selected={t.id === value} tabIndex={t.id === value ? 0 : -1} onClick={() => onChange(t.id)} className={cx('-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 font-medium', t.id === value ? 'border-emerald text-ink' : 'border-transparent text-muted hover:text-ink')}>{t.label}{t.count != null && <span className="ml-1.5 text-xs text-muted">{t.count}</span>}</button>)}
  </div>;
}
export const Meter = ({ value, label }: { value: number; label: string }) => <div role="meter" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} className="h-1.5 w-full overflow-hidden rounded-full bg-[#dfe8e3]"><div className="h-full rounded-full bg-emerald transition-[width] duration-300" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
export const TableWrap = ({ children }: { children: ReactNode }) => <div className="relative overflow-x-auto"><table className="w-full border-collapse">{children}</table></div>;
export function Gate({ need, children }: { need: Action; children: ReactNode }) {
  const role = useStore((x) => x.s.role), setRole = useStore((x) => x.setRole);
  if (can(role, need)) return <>{children}</>;
  const to = need === 'admin.view' ? 'admin' : 'executor';
  return <div className="panel mx-auto mt-10 max-w-xl"><Empty title={`Not available to the ${ROLES[role].label} role`} action={<><Button variant="primary" onClick={() => setRole(to)}>Switch to {ROLES[to].label}</Button><LinkButton to="/app">Go to dashboard</LinkButton></>}><Lock size={15} className="mr-1 inline" aria-hidden />{role === 'beneficiary' ? 'Beneficiaries see only their own information on the dashboard.' : 'This area needs a different demonstration role.'} Demo roles are for evaluation and are not production sign-in.</Empty></div>;
}
export const SyntheticTag = () => <Badge tone="gold">Synthetic data</Badge>;
