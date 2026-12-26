import type { AppState } from '@/domain/types';
import { STATE_VERSION, buildSeed } from './seed';

/** Storage boundary. Swap this implementation for an authenticated API in production; nothing else reads storage. */
export interface Repository { load(): AppState; save(s: AppState): boolean; clear(): void; readonly location: string }
const KEY = 'evertrust.state.v1';

export class BrowserRepository implements Repository {
  readonly location = 'This browser (localStorage)';
  load(): AppState {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const s = JSON.parse(raw) as AppState; if (s.version === STATE_VERSION && Array.isArray(s.estates)) return s; }
    } catch { /* unreadable storage falls back to fresh synthetic data */ }
    return buildSeed();
  }
  save(s: AppState) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }
  clear() { try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ } }
}
export class MemoryRepository implements Repository {
  readonly location = 'Memory only';
  private s: AppState | null = null;
  load() { return this.s ?? buildSeed(); }
  save(s: AppState) { this.s = s; return true; }
  clear() { this.s = null; }
}
export const repository: Repository = typeof localStorage === 'undefined' ? new MemoryRepository() : new BrowserRepository();
