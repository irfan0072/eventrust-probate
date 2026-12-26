import type { AppState, Ref } from '@/domain/types';

export interface Passage { estateId: string; docId: string; docTitle: string; section: number; heading: string; version: number; source: string; text: string; refType: Ref['type'] }
export interface Hit extends Passage { score: number; terms: string[] }

const STOP = new Set('a an and are as at be by can do does for from has have how i in is it me my of on or our s that the their there this to was we what when where which who will with you your about any'.split(' '));
const stem = (w: string) => w.replace(/(ations?|ing|ies|ed|es|s)$/, (m) => (m === 'ies' ? 'y' : '')) || w;
export const tokenize = (t: string) => t.toLowerCase().match(/[a-z0-9$%]+/g)?.filter((w) => !STOP.has(w) && w.length > 1).map((w) => (w.length > 4 ? stem(w) : w)) ?? [];

/** The case filter runs here, before ranking, so another estate's passages never enter the candidate set. */
export function passagesFor(s: AppState, estateId: string): Passage[] {
  const docs = s.documents.filter((d) => d.estateId === estateId && d.status !== 'missing').flatMap((d) => d.sections.map((sec, i) => ({ estateId, docId: d.id, docTitle: d.title, section: i, heading: sec.heading, version: d.version, source: d.source, text: sec.text, refType: 'document' as const })));
  const kb = s.knowledge.filter((k) => !k.estateId || k.estateId === estateId).map((k) => ({ estateId: k.estateId ?? 'organization', docId: k.id, docTitle: k.title, section: 0, heading: k.category, version: k.version, source: 'Knowledge base', text: k.text, refType: 'knowledge' as const }));
  const mem = s.memory.filter((m) => m.approved && (m.scope === 'organization' || m.estateId === estateId)).map((m) => ({ estateId: m.estateId ?? 'organization', docId: m.id, docTitle: 'Approved memory', section: 0, heading: m.source, version: 1, source: m.source, text: m.fact, refType: 'memory' as const }));
  const msg = s.messages.filter((m) => m.estateId === estateId).map((m) => ({ estateId, docId: m.id, docTitle: m.subject, section: 0, heading: `Message to ${m.to}`, version: 1, source: 'Correspondence', text: m.body.replace(/\n+/g, ' '), refType: 'message' as const }));
  return [...docs, ...kb, ...mem, ...msg];
}

/** BM25 lexical ranking (k1 = 1.4, b = 0.7) with a small boost for title and heading matches. */
export function search(s: AppState, estateId: string, query: string, limit = 6): Hit[] {
  const ps = passagesFor(s, estateId), q = [...new Set(tokenize(query))];
  if (!q.length || !ps.length) return [];
  const toks = ps.map((p) => tokenize(p.text)), heads = ps.map((p) => new Set(tokenize(`${p.docTitle} ${p.heading}`)));
  const avg = toks.reduce((n, t) => n + t.length, 0) / ps.length || 1;
  const idf = new Map(q.map((t) => { const df = toks.filter((x, i) => x.includes(t) || heads[i].has(t)).length; return [t, Math.log(1 + (ps.length - df + 0.5) / (df + 0.5))]; }));
  return ps.map((p, i) => {
    let score = 0; const terms: string[] = [];
    for (const t of q) {
      const tf = toks[i].filter((x) => x === t).length, w = idf.get(t)!;
      if (tf) score += w * ((tf * 2.4) / (tf + 1.4 * (0.3 + (0.7 * toks[i].length) / avg)));
      if (heads[i].has(t)) score += w * 0.8;
      if (tf || heads[i].has(t)) terms.push(t);
    }
    return { ...p, score, terms };
  }).filter((h) => h.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
}
export const refLink = (r: Ref, estateId: string) => {
  const q = `?estate=${estateId}`;
  switch (r.type) {
    case 'asset': case 'obligation': return `/assets${q}&record=${r.id}`;
    case 'beneficiary': return `/beneficiaries${q}&record=${r.id}`;
    case 'document': return `/documents${q}&doc=${r.id}${r.section != null ? `&section=${r.section}` : ''}`;
    case 'task': return `/timeline${q}&task=${r.id}`;
    case 'filing': return `/timeline${q}&tab=filings`;
    case 'message': return `/communications${q}&message=${r.id}`;
    case 'knowledge': return `/assistant${q}&tab=knowledge&item=${r.id}`;
    case 'memory': return `/assistant${q}&tab=memory`;
    default: return `/cases/${estateId}`;
  }
};
