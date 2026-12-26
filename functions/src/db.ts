import type { Firestore } from 'firebase-admin/firestore';

export type Data = Record<string, unknown>;
export type Where = [field: string, value: string | boolean];
/** All reads in a transaction must happen before the first write. Firestore requires it and the memory version checks it. */
export interface Tx {
  get<T = Data>(path: string): Promise<T | null>;
  list<T = Data>(collection: string, where?: Where): Promise<(T & { id: string })[]>;
  set(path: string, data: object): void;
  del(path: string): void;
}
export interface Db {
  get<T = Data>(path: string): Promise<T | null>;
  list<T = Data>(collection: string, where?: Where, limit?: number): Promise<(T & { id: string })[]>;
  /** Newest records first, by the `at` field. */
  latest<T = Data>(collection: string, where: Where | undefined, limit: number): Promise<(T & { id: string })[]>;
  /** Runs `fn` atomically. It can run more than once when another writer gets in first. */
  tx<T>(fn: (t: Tx) => Promise<T>): Promise<T>;
}
const plain = (v: object) => JSON.parse(JSON.stringify(v)) as Data; // drops undefined values, which Firestore rejects

export function firestoreDb(fs: Firestore): Db {
  const q = (c: string, w?: Where) => (w ? fs.collection(c).where(w[0], '==', w[1]) : fs.collection(c));
  return {
    get: async <T>(p: string) => ((await fs.doc(p).get()).data() as T | undefined) ?? null,
    list: async <T>(c: string, w?: Where, limit = 1000) => (await q(c, w).limit(limit).get()).docs.map((d) => ({ ...(d.data() as T), id: d.id })),
    latest: async <T>(c: string, w: Where | undefined, limit: number) => (await q(c, w).orderBy('at', 'desc').limit(limit).get()).docs.map((d) => ({ ...(d.data() as T), id: d.id })),
    tx: (fn) => fs.runTransaction((t) => fn({
      get: async <T>(p: string) => ((await t.get(fs.doc(p))).data() as T | undefined) ?? null,
      list: async <T>(c: string, w?: Where) => (await t.get(q(c, w))).docs.map((d) => ({ ...(d.data() as T), id: d.id })),
      set: (p, d) => { t.set(fs.doc(p), plain(d)); },
      del: (p) => { t.delete(fs.doc(p)); },
    }), { maxAttempts: 8 }),
  };
}

/** In-process store with the same optimistic concurrency, for fast tests. It is never used by the deployed function. */
export function memoryDb(): Db & { dump(): Record<string, Data>; failNext(n: number): void } {
  const docs = new Map<string, Data>(), ver = new Map<string, number>(); let fail = 0;
  const parent = (p: string) => p.slice(0, p.lastIndexOf('/'));
  const read = <T>(p: string) => { const d = docs.get(p); return d ? (structuredClone(d) as T) : null; };
  const scan = <T>(c: string, w?: Where) => [...docs.keys()].filter((p) => parent(p) === c).sort().map((p) => ({ ...(read<T>(p) as T), id: p.slice(c.length + 1) })).filter((d) => !w || (d as Data)[w[0]] === w[1]);
  return {
    get: async (p) => read(p), list: async (c, w, limit = 1000) => scan<never>(c, w).slice(0, limit), latest: async (c, w, limit) => scan<never>(c, w).sort((a: Data, b: Data) => String(b.at).localeCompare(String(a.at)) || String(b.id).localeCompare(String(a.id))).slice(0, limit), dump: () => Object.fromEntries(docs), failNext: (n) => { fail = n; },
    async tx(fn) {
      for (let attempt = 0; attempt < 8; attempt++) {
        const seen = new Map<string, number>(), cols = new Map<string, string>(), writes: [string, Data | null][] = [];
        const guard = () => { if (writes.length) throw new Error('Reads must come before writes in a transaction.'); };
        const sig = (c: string) => [...docs.keys()].filter((p) => parent(p) === c).sort().map((p) => `${p}@${ver.get(p)}`).join();
        const out = await fn({
          get: async (p) => { guard(); await null; seen.set(p, ver.get(p) ?? 0); return read(p); },
          list: async (c, w) => { guard(); await null; cols.set(c, sig(c)); return scan<never>(c, w); },
          set: (p, d) => { writes.push([p, plain(d)]); }, del: (p) => { writes.push([p, null]); },
        });
        if (writes.length && fail > 0) { fail--; throw new Error('Simulated storage outage'); }
        if ([...seen].some(([p, v]) => (ver.get(p) ?? 0) !== v) || [...cols].some(([c, s]) => sig(c) !== s)) continue;
        for (const [p, d] of writes) { ver.set(p, (ver.get(p) ?? 0) + 1); if (d) docs.set(p, d); else docs.delete(p); }
        return out;
      }
      throw new Error('Too much contention.');
    },
  };
}
