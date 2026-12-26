import type { Db, Tx } from './db';
import { newId } from './ids';

/** Server-created and append-only. `detail` can name estate records, so the organization view leaves it out. */
export interface AuditRecord {
  id: string; at: string; org: string; actorId: string; actor: string; estateId: string; action: string; recordType: string; recordId: string;
  result: 'success' | 'denied' | 'invalidated' | 'failed'; correlationId: string; detail: string;
}
export type AuditInput = Pick<AuditRecord, 'org' | 'actorId' | 'actor' | 'action' | 'correlationId'> & Partial<AuditRecord>;
export const auditRecord = (a: AuditInput, now: Date): AuditRecord => ({ estateId: '', recordType: '', recordId: '', result: 'success', detail: '', ...a, id: newId(), at: now.toISOString() });
export const writeAudit = (t: Pick<Tx, 'set'>, a: AuditInput, now: Date) => { const r = auditRecord(a, now); t.set(`orgs/${r.org}/audit/${r.id}`, r); };
export const denied = (db: Db, a: AuditInput, now: Date) => db.tx(async (t) => writeAudit(t, { ...a, result: 'denied' }, now));
/** Organization administrators see what happened and who did it, without estate content. */
export const redact = ({ detail: _, ...a }: AuditRecord) => a;
