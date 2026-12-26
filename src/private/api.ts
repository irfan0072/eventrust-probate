import type { Asset, Beneficiary, Doc, Filing, Finding, Obligation, Scenario, Task, Stage } from '@/domain/types';
import type { Totals } from '@/domain/finance';

export class ApiFailure extends Error { constructor(readonly status: number, readonly code: string, message: string) { super(message); } }
let onEnd: (code: string) => void = () => undefined;
export const onSessionEnd = (f: (code: string) => void) => { onEnd = f; };
const offline = () => new ApiFailure(0, 'offline', 'The server could not be reached. Nothing was saved. Check your connection and try again.');

async function send(method: string, path: string, body?: BodyInit, headers: Record<string, string> = {}): Promise<Response> {
  let r: Response;
  try { r = await fetch(`/api/v1/${path}`, { method, body, credentials: 'same-origin', cache: 'no-store', headers: { 'x-evertrust-request': '1', ...headers }, signal: AbortSignal.timeout(30_000) }); } catch { throw offline(); }
  if (r.ok) return r;
  const e = r.headers.get('content-type')?.includes('json') ? ((await r.json()) as { error?: { code: string; message: string } }).error : undefined;
  if (r.status === 401 && path !== 'session') onEnd(e?.code ?? 'signed_out');
  throw new ApiFailure(r.status, e?.code ?? 'unavailable', e?.message ?? 'The service is not available right now. Try again.');
}
export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await send(method, path, body === undefined ? undefined : JSON.stringify(body), body === undefined ? {} : { 'content-type': 'application/json' });
  if (!r.headers.get('content-type')?.includes('json')) throw new ApiFailure(503, 'unavailable', 'The private service is not running on this site.');
  return r.json() as Promise<T>;
}
export const uploadFile = async (path: string, file: File, info: object) => (await send('POST', path, file, { 'content-type': 'application/octet-stream', 'x-file-info': encodeURIComponent(JSON.stringify(info)) })).json() as Promise<{ state: string; textRead: boolean }>;
export async function saveDownload(path: string, name: string) {
  const url = URL.createObjectURL(await (await send('GET', path)).blob()), a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export interface Me { user: { id: string; name: string; email: string; mfa: boolean }; orgs: { id: string; name: string; role: string; status: string; mfaRequired: boolean }[] }
export interface OrgView { id: string; name: string; role: 'attorney' | 'executor' | 'beneficiary' | 'admin'; memberId: string; permissions: string[]; timeZone: string; assistant: { mode: string }; fileScanning: boolean }
export interface EstateRow { id: string; caseId: string; name: string; stage: Stage; updatedAt: string; distributableCents: number; insolvent: boolean; blockers: number; openTasks: number; approval: string }
export type WDoc = Doc & { file?: { state: string; name: string; type: string; size: number }; history?: { version: number; at: string; by: string; status: string }[] };
export interface WMessage { id: string; beneficiaryId: string; to: string; subject: string; body: string; tone: string; status: 'draft' | 'in review' | 'approved' | 'released'; updatedAt: string; authorId: string; submittedById?: string; approvedBy?: string }
export interface EstateView {
  revision: number; permissions: string[]; estate: { id: string; caseId: string; name: string; decedent: string; dateOfDeath: string; jurisdiction: string; court: string; executor: string; attorney: string; stage: Stage; notes: string; counselNotes?: string; legalHold: { on: boolean } | null };
  assets: Asset[]; obligations: Obligation[]; beneficiaries: Beneficiary[]; documents: WDoc[]; tasks: Task[]; filings: Filing[]; scenarios: Scenario[]; findings: Finding[]; messages: WMessage[]; releases: { id: string; beneficiaryId: string; kind: string; status: string; at: string }[];
  totals: Totals; blockers: { code: string; message: string }[]; readiness: { score: number; parts: { label: string; weight: number; score: number; missing: string[] }[] };
  approval: { status: 'Draft' | 'Review requested' | 'Approved simulation'; fingerprint?: string; distributableCents?: number; requestedBy?: string; requestedById?: string; requestedAt?: string; approvedBy?: string; approvedAt?: string; note?: string; invalidatedReason?: string; history: { event: string; at: string; actor: string; reason: string; distributableCents: number }[] };
}
