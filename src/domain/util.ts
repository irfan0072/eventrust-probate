export const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const usd = (cents: number, decimals = false) => {
  const showCents = decimals || cents % 100 !== 0;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: showCents ? 2 : 0, maximumFractionDigits: showCents ? 2 : 0 }).format(cents / 100);
};
export const usdShort = (cents: number) => {
  const d = cents / 100, a = Math.abs(d), s = d < 0 ? '-' : '';
  return a >= 1e6 ? `${s}$${new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 3 }).format(a / 1e6)}M` : a >= 1e3 ? `${s}$${Math.round(a / 1e3)}K` : `${s}$${Math.round(a)}`;
};
export const pct = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 2 : 0)}%`;
/** Parses user-entered currency text into integer cents. Returns null when it is not a valid non-negative amount. */
export const parseMoney = (s: string): number | null => {
  const t = s.replace(/[$,\s]/g, '');
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(t)) return null;
  const [w, f = ''] = t.split('.');
  return Number(w) * 100 + Number(f.padEnd(2, '0'));
};
export const parsePercent = (s: string): number | null => {
  const t = s.replace(/[%\s]/g, '');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null;
  const [w, f = ''] = t.split('.');
  const b = Number(w) * 100 + Number(f.padEnd(2, '0'));
  return b > 10000 ? null : b;
};
const pad = (n: number) => String(n).padStart(2, '0');
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
let clock = () => new Date();
/** Makes due dates follow one organization's calendar for the whole page. */
export const setZoneClock = (zone: string) => { clock = () => zonedNow(zone); };
/** Runs synchronous date logic at a fixed moment, for example "now" in an organization's time zone. */
export const withClock = <T>(at: Date, fn: () => T): T => { const old = clock; clock = () => new Date(at); try { return fn(); } finally { clock = old; } };
/** A Date whose local calendar fields match the wall clock in `zone`. Use it only for calendar-day comparisons. */
export const zonedNow = (zone: string, at = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
};
export const dayOffset = (n: number, from = clock()) => { const d = new Date(from); d.setDate(d.getDate() + n); return isoDate(d); };
export const daysUntil = (iso: string, now = clock()) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
};
export const fmtDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y) return 'Not recorded';
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};
export const fmtTime = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
export const dueLabel = (iso: string) => {
  const n = daysUntil(iso);
  return n < 0 ? `${-n} day${n === -1 ? '' : 's'} overdue` : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : `Due in ${n} days`;
};
/** CSV cell encoding that also neutralizes spreadsheet formula injection. */
export const csvCell = (v: unknown) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
export const download = (name: string, text: string, type = 'text/plain') => {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
