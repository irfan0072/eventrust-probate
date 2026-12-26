import { useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { Arrow, Box, DiagramFrame, type BoxSpec, type Edge } from '@/components/diagrams';
import { Badge, Button, Confirm, Input, Notice, PageHeader, Panel, SyntheticTag, TableWrap, type Tone } from '@/components/ui';
import { repository } from '@/data/repository';
import { totalsFor } from '@/domain/finance';
import { RULES } from '@/domain/automation';
import { can, ROLES } from '@/domain/permissions';
import type { AppState } from '@/domain/types';
import { download, isoDate, toCsv } from '@/domain/util';
import { useStore } from '@/store/store';

type Level = 'Low' | 'Moderate' | 'High';
interface Entity { id: string; name: string; what: string; fields: [string, string][]; rel: string[]; level: Level; keep: string; sample(s: AppState): unknown }
const first = <T extends { estateId?: string }>(xs: T[], s: AppState) => xs.find((x) => x.estateId === s.estateId) ?? xs[0];
const CASE = 'Kept with the estate until it is deleted or the demo is reset';
const ENTITIES: Entity[] = [
  { id: 'users', name: 'Users', what: 'Demo personas used by the role switcher.', fields: [['label', 'Role name'], ['person', 'Fictional person shown as the actor'], ['title', 'Position'], ['summary', 'What the role covers']], rel: ['audit', 'approvals'], level: 'Moderate', keep: 'Defined in code, not stored', sample: (s) => ROLES[s.role] },
  { id: 'estates', name: 'Estates', what: 'One probate matter. Every case record points to it.', fields: [['caseId', 'Case reference'], ['decedent', 'Person who died'], ['jurisdiction', 'Entered by a person'], ['executor / attorney', 'Assigned people'], ['stage', 'One of five stages'], ['notes', 'Free text']], rel: ['beneficiaries', 'assets', 'liabilities', 'documents', 'tasks', 'filings'], level: 'High', keep: CASE, sample: (s) => s.estates.find((e) => e.id === s.estateId) },
  { id: 'beneficiaries', name: 'Beneficiaries', what: 'People who may receive a share.', fields: [['shareBps', 'Share in basis points'], ['relationship', 'Relation to the decedent'], ['email / preference', 'Contact details'], ['verified', 'Identity checked by a person'], ['instructionDocId', 'Document that supports the share']], rel: ['estates', 'allocations', 'documents', 'communications'], level: 'High', keep: CASE, sample: (s) => first(s.beneficiaries, s) },
  { id: 'assets', name: 'Assets', what: 'Property and accounts, with evidence.', fields: [['valueCents', 'Value in integer cents'], ['inclusion', 'Included, excluded or unresolved'], ['liquid', 'Available as cash'], ['verified', 'Compared with evidence by a person'], ['evidenceIds', 'Supporting documents'], ['account', 'Masked reference only']], rel: ['estates', 'documents', 'allocations'], level: 'High', keep: CASE, sample: (s) => first(s.assets, s) },
  { id: 'liabilities', name: 'Liabilities, expenses and reserves', what: 'Amounts deducted before distribution.', fields: [['kind', 'Liability, expense or reserve'], ['amountCents', 'Amount in integer cents'], ['status', 'Confirmed, pending, disputed or settled'], ['creditor', 'Who is owed']], rel: ['estates', 'documents', 'allocations'], level: 'High', keep: CASE, sample: (s) => first(s.obligations, s) },
  { id: 'documents', name: 'Documents', what: 'Text passages and the fields extracted from them.', fields: [['sections', 'Passages used for search and citations'], ['fields', 'Extracted values with evidence and decision'], ['valuations', 'Asset values that the document supports'], ['status', 'Missing, received or reviewed'], ['version / source', 'Where it came from']], rel: ['estates', 'assets', 'liabilities', 'findings'], level: 'High', keep: CASE, sample: (s) => { const d = first(s.documents, s); return d && { ...d, sections: d.sections.slice(0, 1) }; } },
  { id: 'tasks', name: 'Tasks', what: 'Work with an owner and a date.', fields: [['due', 'Date entered by a person or a rule'], ['priority', 'Low to critical'], ['dependsOn', 'Prerequisite tasks'], ['ruleKey', 'Stable key that prevents duplicates']], rel: ['estates', 'documents', 'rules'], level: 'Moderate', keep: CASE, sample: (s) => first(s.tasks, s) },
  { id: 'filings', name: 'Filings', what: 'Court filing progress. References are typed in by a person.', fields: [['stage', 'Position in five stages'], ['reference', 'Entered after filing'], ['ackReference', 'Entered after acknowledgement'], ['history', 'Stage changes']], rel: ['estates'], level: 'Moderate', keep: CASE, sample: (s) => first(s.filings, s) },
  { id: 'communications', name: 'Communications', what: 'Messages to beneficiaries. None are sent.', fields: [['beneficiaryId', 'Recipient'], ['body', 'Message text'], ['status', 'Draft, in review or simulated outbox'], ['approvedBy', 'Reviewer']], rel: ['beneficiaries', 'approvals'], level: 'High', keep: CASE, sample: (s) => first(s.messages, s) },
  { id: 'scenarios', name: 'Scenarios', what: 'Saved adjustments. They never change source records.', fields: [['adjustments', 'Values, claims, costs, reserves and shares'], ['baselineDistributable', 'Result when saved'], ['simulatedDistributable', 'Simulated result when saved']], rel: ['assets', 'allocations'], level: 'Moderate', keep: 'Until deleted or reset', sample: (s) => first(s.scenarios, s) ?? 'No scenario is saved yet.' },
  { id: 'allocations', name: 'Allocations', what: 'Projected amount for each beneficiary. Calculated, never stored.', fields: [['shareBps', 'Share used'], ['cents', 'Projected amount after rounding']], rel: ['beneficiaries', 'assets', 'liabilities', 'approvals'], level: 'High', keep: 'Not stored', sample: (s) => totalsFor(s, s.estateId).allocations[0] ?? 'No beneficiary is recorded.' },
  { id: 'approvals', name: 'Approvals', what: 'Human decision on one exact set of figures.', fields: [['status', 'Draft, Review requested or Approved simulation'], ['fingerprint', 'Identifies the approved inputs'], ['approvedBy / approvedAt', 'Who and when'], ['invalidatedReason', 'Why it returned to draft']], rel: ['allocations', 'audit'], level: 'Moderate', keep: CASE, sample: (s) => first(s.approvals, s) ?? 'No approval is recorded.' },
  { id: 'agents', name: 'Agent runs', what: 'Observable record of each review or question.', fields: [['mode', 'Local Rules or Live AI'], ['trace', 'Module, status, records, duration and result'], ['durationMs', 'Total time']], rel: ['findings', 'audit'], level: 'Moderate', keep: 'Latest 60 runs', sample: (s) => { const r = first(s.runs, s); return r ? { ...r, trace: r.trace.slice(0, 1) } : 'No run is recorded yet.'; } },
  { id: 'findings', name: 'Findings', what: 'Issues found by a review or a rule. Each has a source.', fields: [['severity', 'Critical, warning or info'], ['refs', 'Source records and passages'], ['recommendation', 'Suggested action'], ['status', 'Open, accepted or dismissed']], rel: ['agents', 'documents', 'assets', 'memory'], level: 'Moderate', keep: 'Replaced by the next review. Decisions carry over', sample: (s) => first(s.findings, s) ?? 'No finding is recorded.' },
  { id: 'memory', name: 'Memory', what: 'Approved facts for one case or the organization.', fields: [['scope', 'Case or organization'], ['fact', 'The statement'], ['source / at', 'Where and when it was recorded'], ['approved', 'Only approved facts are used']], rel: ['findings', 'estates'], level: 'Moderate', keep: 'Until cleared or reset', sample: (s) => first(s.memory, s) ?? 'No fact is saved.' },
  { id: 'rules', name: 'Rules', what: 'Automation definitions and their log.', fields: [['trigger', 'What starts the rule'], ['action', 'What it does'], ['key', 'Stable key for each effect'], ['result', 'Outcome']], rel: ['tasks', 'findings', 'approvals'], level: 'Low', keep: 'Latest 300 log entries', sample: (s) => first(s.ruleLog, s) ?? RULES.missingEvidence },
  { id: 'audit', name: 'Audit events', what: 'History of changes, runs, decisions and exports.', fields: [['at / role / actor', 'When and who'], ['action / record', 'What was affected'], ['before / after', 'Values'], ['source / outcome', 'Origin and result']], rel: ['users', 'approvals', 'agents'], level: 'High', keep: 'Until reset. The interface has no edit or delete', sample: (s) => first(s.audit, s) },
];
const LT: Record<Level, Tone> = { Low: 'neutral', Moderate: 'gold', High: 'bad' };
const short: Record<string, string> = { liabilities: 'Obligations', communications: 'Messages', agents: 'Agent runs', audit: 'Audit events' };
const POS: Record<string, [number, number]> = { users: [0, 0], audit: [1, 0], agents: [2, 0], findings: [3, 0], memory: [4, 0], filings: [0, 1], estates: [1, 1], documents: [2, 1], assets: [3, 1], scenarios: [4, 1], rules: [0, 2], tasks: [1, 2], beneficiaries: [2, 2], liabilities: [3, 2], communications: [1, 3], approvals: [2, 3], allocations: [3, 3] };
const BOXES: BoxSpec[] = ENTITIES.map((e) => { const [c, r] = POS[e.id]; return { id: e.id, x: 10 + c * 178, y: 12 + r * 96, w: 142, h: 46, title: short[e.id] ?? e.name }; });
const EDGES: Edge[] = [...new Set(ENTITIES.flatMap((e) => e.rel.map((r) => [e.id, r].sort().join('|'))))].map((k) => { const [from, to] = k.split('|'); return { from, to }; });

export default function DataGov() {
  const s = useStore((x) => x.s), reset = useStore((x) => x.reset), setRole = useStore((x) => x.setRole), logExport = useStore((x) => x.logExport), toast = useStore((x) => x.toast);
  const [sel, setSel] = useState('estates'), [q, setQ] = useState(''), [ask, setAsk] = useState(false);
  const e = ENTITIES.find((x) => x.id === sel)!, near = new Set([sel, ...EDGES.filter((x) => x.from === sel || x.to === sel).flatMap((x) => [x.from, x.to])]);
  const list = ENTITIES.filter((x) => `${x.name} ${x.what} ${x.fields.flat().join(' ')}`.toLowerCase().includes(q.toLowerCase()));
  const canReset = can(s.role, 'data.reset'), canExport = can(s.role, 'data.export'), stamp = isoDate(new Date());
  const json = () => { download(`evertrust-data-${stamp}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), notice: 'Synthetic demonstration data', ...s }, null, 2), 'application/json'); logExport('Full data export (JSON)'); toast('JSON export created'); };
  const csv = () => {
    const name = (id: string) => s.estates.find((x) => x.id === id)?.caseId ?? id, doc = (ids: string[]) => ids.map((i) => s.documents.find((d) => d.id === i)?.title ?? i).join('; ');
    const rows = [['Case', 'Type', 'Name', 'Category', 'Amount (USD)', 'Status', 'Verified', 'Evidence'],
      ...s.assets.map((a) => [name(a.estateId), 'asset', a.name, a.category, (a.valueCents / 100).toFixed(2), a.inclusion, a.verified ? 'yes' : 'no', doc(a.evidenceIds)]),
      ...s.obligations.map((o) => [name(o.estateId), o.kind, o.name, o.category, (o.amountCents / 100).toFixed(2), o.status, o.verified ? 'yes' : 'no', doc(o.evidenceIds)])];
    download(`evertrust-inventory-${stamp}.csv`, toCsv(rows), 'text/csv'); logExport('Inventory export (CSV)'); toast('CSV export created');
  };
  return (
    <>
      <PageHeader title="Data governance" sub="What EverTrust stores, how records relate, how sensitive they are and how to remove them." actions={<SyntheticTag />} />
      <div className="space-y-5">
        <Panel title="Your data in this browser">
          <p className="mb-3 max-w-[72ch]">Storage location: <strong>{repository.location}</strong>. Nothing is sent to a server when you edit a record. Retention preference: {s.settings.retentionDays} days. It is a recorded policy, and this demo does not delete records automatically.</p>
          <div className="flex flex-wrap gap-2">
            <Button icon={Download} variant="primary" need="data.export" onClick={json}>Export all data (JSON)</Button>
            <Button icon={Download} need="data.export" onClick={csv}>Export inventory (CSV)</Button>
            <Button icon={RotateCcw} variant="danger" need="data.reset" onClick={() => setAsk(true)}>Reset demo data</Button>
          </div>
          {(!canReset || !canExport) && <div className="mt-3"><Notice title="A different role is needed" action={<Button small onClick={() => setRole('admin')}>Switch to Administrator</Button>}>{canExport ? 'Only the Administrator role can reset demo data.' : 'The Beneficiary role cannot export or reset data.'}</Notice></div>}
        </Panel>
        <Panel title="Record relationships" aside={<span className="text-muted">Select a record to see its links</span>}>
          <DiagramFrame width={880} height={362} title="Record relationships" desc="Each box is a record type. Lines show links between them.">
            {EDGES.map((x) => <Arrow key={`${x.from}-${x.to}`} e={{ ...x, dim: x.from !== sel && x.to !== sel }} boxes={BOXES} />)}
            {BOXES.map((b) => <g key={b.id} opacity={near.has(b.id) ? 1 : 0.55}><Box b={{ ...b, tone: b.id === sel ? 'green' : near.has(b.id) ? 'mint' : 'plain' }} active={b.id === sel} onClick={() => setSel(b.id)} /></g>)}
          </DiagramFrame>
        </Panel>
        <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
          <Panel title="Data dictionary">
            <Input label="Search records and fields" type="search" value={q} onChange={(ev) => setQ(ev.target.value)} />
            <ul className="mt-3 max-h-[420px] overflow-y-auto">{list.map((x) => <li key={x.id}><button type="button" aria-pressed={x.id === sel} onClick={() => setSel(x.id)} className={`w-full rounded-md px-2.5 py-1.5 text-left ${x.id === sel ? 'bg-mint font-medium' : 'hover:bg-mint'}`}>{x.name}</button></li>)}{!list.length && <li className="p-2 text-muted">No record or field matches.</li>}</ul>
          </Panel>
          <Panel title={e.name} aside={<Badge tone={LT[e.level]}>{e.level} sensitivity</Badge>} pad={false}>
            <div className="p-4"><p>{e.what}</p><p className="mt-1 text-muted">Retention: {e.keep}.</p>
              <p className="mt-3 flex flex-wrap items-center gap-1.5"><span className="text-muted">Linked to</span>{[...near].filter((x) => x !== sel).map((r) => <Button key={r} small onClick={() => setSel(r)}>{ENTITIES.find((x) => x.id === r)!.name}</Button>)}</p></div>
            <TableWrap><thead><tr><th className="th">Field</th><th className="th">Meaning</th></tr></thead><tbody>{e.fields.map(([f, m]) => <tr key={f}><td className="td whitespace-nowrap font-medium"><code>{f}</code></td><td className="td">{m}</td></tr>)}</tbody></TableWrap>
            <div className="p-4"><h3 className="mb-2 text-base">Live synthetic example</h3>{canExport ? <pre className="max-h-72 overflow-auto rounded-lg bg-canvas p-3 text-xs leading-relaxed">{JSON.stringify(e.sample(s), null, 2)}</pre> : <p className="text-muted">Examples are hidden from the Beneficiary role.</p>}</div>
          </Panel>
        </div>
      </div>
      <Confirm open={ask} onClose={() => setAsk(false)} onConfirm={reset} danger confirm="Reset demo data" title="Reset demo data?"><p>This removes every estate, edit, scenario, message and audit event stored in this browser. A fresh synthetic set replaces them. You cannot undo this. Export first if you want a copy.</p></Confirm>
    </>
  );
}
