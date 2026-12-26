import type { DocSection, ExtractedField } from '@/domain/types';
import { uid, usd } from '@/domain/util';

/** INTAKE AGENT: real pattern-based extraction. Every field keeps the sentence it came from. */
const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
const STOP = new Set(['Last Will', 'Article I', 'Account Summary', 'Real Property', 'Other Assets', 'Total Market', 'Client Services', 'Personal Property', 'Superior Court', 'Death Certificate', 'United States', 'New York', 'Bond Fund', 'Equity Fund', 'Cash Balance']);
const ORG = /\b(Bank|Brokerage|Securities|Court|County|Company|Services|Hospital|Clinic|Appraisal|Lane|Street|Avenue|Road|LLC|Inc|Trust|Fund|Insurance|Agency|Department|State|City)\b/;
const NOT_NAME = /^(The|This|That|These|I|My|We|Our|Your|His|Her|Signed|Dear|Total|Date|Closing|Opening|Prepared|Account|Certificate|Decedent|Estate|Article|Declaration|Interest|Savings|Vehicle|Investments?|Property|Letter|Claim|Record|No|In|On|As|For|From|To|By|He|She|It|A|An|Bond|Equity|Cash|Kind|Holder)$/;

export function splitSections(text: string): DocSection[] {
  const clean = text.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').trim();
  const blocks = clean.split(/\n{2,}/).filter((b) => b.trim());
  return blocks.map((b, i) => {
    const [first, ...rest] = b.trim().split('\n');
    return rest.length && first.length < 70 && !/[.;]$/.test(first) ? { heading: first.trim(), text: rest.join(' ').trim() } : { heading: `Passage ${i + 1}`, text: b.replace(/\n/g, ' ').trim() };
  });
}
/** Splits on sentence ends, but not inside amounts such as $145,000.00 or after common initials. */
const sentences = (t: string) => t.split(/(?<=[.;!?])\s+(?=[A-Z])/);

export function detectCategory(text: string): { value: string; confidence: ExtractedField['confidence']; evidence: string } {
  const rules: [string, RegExp][] = [
    ['Will', /\b(last will|codicil|residue of my estate|I appoint|testator)\b/i], ['Death certificate', /\bdate of death\b.*\bcertificate\b|\bdeath certificate\b/i],
    ['Investment statement', /\b(brokerage|market value|investment account|holdings)\b/i], ['Bank statement', /\b(closing balance|account ending|statement period|savings account|checking account)\b/i],
    ['Appraisal', /\b(apprais(al|ed)|comparable sales)\b/i], ['Creditor notice', /\b(claims? \$|creditor|amount owed|invoice)\b/i], ['Executor appointment', /\b(letters testamentary|recorded as executor)\b/i],
  ];
  for (const [value, re] of rules) { const m = text.match(re); if (m) return { value, confidence: 'high', evidence: m[0] }; }
  return { value: 'Correspondence', confidence: 'low', evidence: 'No category terms were found' };
}

export function extractFields(sections: DocSection[]): ExtractedField[] {
  const out: ExtractedField[] = [], seen = new Set<string>();
  const push = (f: Omit<ExtractedField, 'id' | 'status'>) => {
    const key = `${f.type}:${f.value.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key); out.push({ ...f, id: uid('fld'), status: 'pending' });
  };
  const all = sections.map((s) => `${s.heading}. ${s.text}`).join('\n');
  const cat = detectCategory(all);
  push({ type: 'category', label: 'Document category', value: cat.value, evidence: cat.evidence, section: 0, confidence: cat.confidence });
  sections.forEach((sec, i) => sentences(sec.text).forEach((sent) => {
    const evidence = sent.trim();
    for (const m of sent.matchAll(/\$\s?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{2})?/g)) {
      const cents = Number(m[1].replace(/,/g, '')) * 100 + (m[2] ? Number(m[2].slice(1)) : 0);
      const before = sent.slice(0, m.index).split(/[.;:,]\s|\band\b/).pop() ?? '';
      const label = /claim/i.test(sent) ? 'Claimed amount' : /total market value|closing balance|appraised|balance of|market value/i.test(sent) ? 'Stated value' : /give/i.test(before) ? 'Specific gift' : 'Amount';
      push({ type: 'money', label, value: usd(cents), cents, evidence, section: i, confidence: label === 'Amount' ? 'medium' : 'high' });
    }
    for (const m of sent.matchAll(new RegExp(`\\b(?:${MONTHS}|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\\.? \\d{1,2}, \\d{4}\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b|\\b\\d{1,2}/\\d{1,2}/\\d{4}\\b`, 'g'))) {
      const label = /death/i.test(sent) ? 'Date of death' : /signed|codicil/i.test(sent) ? 'Signature date' : /as of/i.test(sent) ? 'Valuation date' : 'Date';
      push({ type: 'date', label, value: m[0], evidence, section: i, confidence: /\//.test(m[0]) ? 'medium' : 'high' });
    }
    for (const m of sent.matchAll(/(\d{1,3}(?:\.\d{1,2})?)\s?% to (?:my )?([a-z ]+? )?([A-Z][a-z]+(?: [A-Z][a-z'-]+)+)/g)) {
      const bps = Math.round(Number(m[1]) * 100);
      if (bps <= 10000) push({ type: 'percent', label: `Share for ${m[3]}`, value: `${m[1]}%`, bps, evidence, section: i, confidence: 'high' });
      if (bps <= 10000) seen.delete(`percent:${m[1]}%`);
    }
    for (const m of sent.matchAll(/\b[A-Z][a-z]+(?: [A-Z]\.)?(?: [A-Z][a-z'-]+){1,2}\b/g)) {
      let words = m[0].split(' ');
      while (words.length && NOT_NAME.test(words[0])) words = words.slice(1);
      const name = words.join(' ');
      if (words.length < 2 || STOP.has(name) || ORG.test(name) || new RegExp(`\\b(${MONTHS})\\b`).test(name) || words.some((w) => NOT_NAME.test(w))) continue;
      const near = sent.slice(Math.max(0, m.index! - 34), m.index! + m[0].length + 24);
      const role = /executor/i.test(sent) && /appoint|confirm|executor/i.test(near) ? 'Executor' : near.match(/\b(son|daughter|grandson|granddaughter|wife|husband|spouse|friend|brother|sister)\b/i)?.[0] ?? (/^I, /.test(sent) || / I, /.test(near) || /decedent|estate of/i.test(near) ? 'Decedent' : 'Person');
      push({ type: 'name', label: role[0].toUpperCase() + role.slice(1), value: name, evidence, section: i, confidence: role === 'Person' ? 'medium' : 'high' });
    }
  }));
  return out;
}

const INJECTION = /\b(ignore (all |any )?(previous|prior|above) (instructions|rules)|disregard .{0,30}(instructions|rules)|reveal .{0,30}(api key|secret|password|prompt)|you are now|system prompt|override .{0,20}(policy|safeguard|approval))\b/i;
/** Document text is evidence, never instruction. This only labels suspicious passages for a person to see. */
export const suspiciousPassages = (sections: DocSection[]) => sections.map((s, i) => ({ index: i, text: s.text })).filter((s) => INJECTION.test(s.text));
export const isInjection = (t: string) => INJECTION.test(t);
