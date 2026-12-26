import type { Principal } from './authz';
import type { Db } from './db';

/** Sign-in provider. The Firebase version checks signatures, expiry and revocation on every call. */
export interface Identity {
  verifyIdToken(token: string): Promise<Principal>;
  createSession(idToken: string, maxAgeMs: number): Promise<string>;
  verifySession(cookie: string): Promise<Principal>;
  revokeAll(uid: string): Promise<void>;
}
export interface Files { put(path: string, data: Buffer, type: string): Promise<void>; get(path: string): Promise<Buffer | null>; move(from: string, to: string): Promise<void>; del(prefix: string): Promise<void> }
/** Malware scanning. Without a configured scanner the result is `unavailable` and files stay in quarantine. */
export interface Scanner { name: string; scan(data: Buffer, name: string): Promise<'clean' | 'infected' | 'unavailable'> }
export interface ModelReply { text: string; citedIds: string[]; insufficientEvidence: boolean }
/** Optional external model. `null` keeps every answer in Local Rules. */
export interface Model { name: string; ask(question: string, facts: string[], sources: { id: string; label: string; quote: string }[]): Promise<ModelReply> }
export interface Ports { db: Db; identity: Identity; files: Files; scanner: Scanner; model: Model | null; now(): Date; origins: string[]; log(entry: Record<string, unknown>): void }
