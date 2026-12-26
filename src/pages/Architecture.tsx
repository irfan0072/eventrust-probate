import { Arrow, Box, DiagramFrame, Sequence, type BoxSpec, type Edge } from '@/components/diagrams';
import { Badge, LinkButton, PageHeader, Panel, TableWrap } from '@/components/ui';

const B: BoxSpec[] = [
  { id: 'ui', x: 250, y: 10, w: 400, h: 56, title: 'User interface', sub: 'React pages, forms, charts and dialogs', tone: 'mint' },
  { id: 'perm', x: 250, y: 104, w: 190, h: 60, title: 'Permissions', sub: 'One map, checked on every write' },
  { id: 'store', x: 460, y: 104, w: 190, h: 60, title: 'Store', sub: 'Validate, change, audit, save', tone: 'green' },
  { id: 'orch', x: 10, y: 206, w: 210, h: 60, title: 'Orchestrator', sub: 'Intent, routing and validation', tone: 'green' },
  { id: 'fin', x: 350, y: 206, w: 200, h: 60, title: 'Financial engine', sub: 'Integer cents and basis points', tone: 'sand' },
  { id: 'auto', x: 690, y: 206, w: 200, h: 60, title: 'Automation', sub: 'Nine keyed rules' },
  { id: 'agents', x: 10, y: 310, w: 210, h: 74, title: 'Six specialists', sub: 'Intake, evidence, timeline, financial, communication, governance' },
  { id: 'ret', x: 260, y: 310, w: 180, h: 74, title: 'Retrieval', sub: 'Case filter, then BM25 ranking' },
  { id: 'mem', x: 470, y: 310, w: 180, h: 74, title: 'Memory and knowledge', sub: 'Case and organization facts' },
  { id: 'audit', x: 690, y: 310, w: 200, h: 74, title: 'Audit history', sub: 'Before, after, source, outcome' },
  { id: 'ai', x: 10, y: 432, w: 210, h: 66, title: 'Model provider', sub: 'Optional server function. Off by default', tone: 'future' },
  { id: 'repo', x: 260, y: 432, w: 390, h: 66, title: 'Repository', sub: 'load, save and clear behind one interface' },
  { id: 'disk', x: 690, y: 432, w: 200, h: 66, title: 'Persistence', sub: 'localStorage in this browser', tone: 'mint' },
];
const EDGES: Edge[] = [
  { from: 'ui', to: 'perm' }, { from: 'ui', to: 'store' }, { from: 'perm', to: 'store' }, { from: 'ui', to: 'orch' }, { from: 'store', to: 'fin' }, { from: 'store', to: 'auto' }, { from: 'orch', to: 'fin' },
  { from: 'orch', to: 'agents' }, { from: 'agents', to: 'ret' }, { from: 'ret', to: 'mem' }, { from: 'auto', to: 'audit' }, { from: 'agents', to: 'ai', dashed: true }, { from: 'mem', to: 'repo' }, { from: 'repo', to: 'disk' },
];
const TABLE: [string, string, string][] = [
  ['Sign-in and roles', 'Demo role switcher and a central permission map in the browser', 'Identity provider, server sessions and server-side authorization'],
  ['Storage', 'localStorage behind a repository interface', 'Managed relational database with encryption, backups and a chosen region'],
  ['Case isolation', 'Estate filter in every query and before retrieval ranking', 'Row-level security enforced by the database'],
  ['Calculations', 'Pure, deterministic engine shared by all pages', 'The same engine, also run on the server before each approval'],
  ['Assistant', 'Local Rules agents. A server function for model replies is written and runs only where a key is set', 'Monitored provider, shared rate limits and an evaluation set'],
  ['Retrieval', 'BM25 over case passages', 'Lexical and semantic search with a tenant-scoped index'],
  ['Audit', 'Append-only interface, stored in the browser', 'Write-once server log with retention controls'],
  ['Messages, filings and payments', 'Simulated outbox and manual references. No payments', 'Email or portal integration after legal review. Payments stay out of scope'],
];
export default function Architecture() {
  return (
    <>
      <PageHeader title="Architecture" sub="EverTrust is a browser application with a deterministic core. The assistant reads the same records and calls the same engine as every page." actions={<><LinkButton to="/data">Data model</LinkButton><LinkButton to="/security">Controls</LinkButton></>} />
      <div className="space-y-5">
        <Panel title="System overview" aside={<Badge tone="neutral">Dashed: optional</Badge>}>
          <DiagramFrame width={900} height={510} title="System overview" desc="The interface calls the store through permissions. The store uses the financial engine, automation, audit and repository. The orchestrator uses specialists, retrieval and memory.">
            {EDGES.map((e) => <Arrow key={`${e.from}-${e.to}`} e={e} boxes={B} />)}{B.map((b) => <Box key={b.id} b={b} />)}
          </DiagramFrame>
          <p className="mt-4 max-w-[75ch] text-muted">Every write follows one path: permission check, schema validation, change on a copy, audit event, automation rules, then save. Totals, readiness and alerts are derived when a page renders. They are not stored, so they cannot go out of date.</p>
        </Panel>
        <Panel title="Document ingestion">
          <Sequence title="Document ingestion" desc="A file is read in the browser, fields are extracted, and a person confirms each one before records change." actors={['Person', 'Documents page', 'Intake agent', 'Store', 'Audit history']} steps={[
            { from: 0, to: 1, text: 'Upload or paste' }, { from: 1, to: 1, text: 'Check type and size, read text' }, { from: 1, to: 2, text: 'Send passages' }, { from: 2, to: 1, text: 'Fields with evidence', reply: true }, { from: 1, to: 3, text: 'Add document' }, { from: 0, to: 1, text: 'Accept, edit, reject' }, { from: 1, to: 3, text: 'Apply confirmed field' }, { from: 3, to: 4, text: 'Record before and after' }]} />
        </Panel>
        <Panel title="Estate review">
          <Sequence title="Estate review" desc="The orchestrator runs each enabled specialist on one estate, drops findings without sources and stores the trace." actors={['Person', 'Store', 'Specialists', 'Financial engine', 'Audit history']} steps={[
            { from: 0, to: 1, text: 'Run estate review' }, { from: 1, to: 1, text: 'Check permission' }, { from: 1, to: 2, text: 'One estate only' }, { from: 2, to: 3, text: 'Request totals' }, { from: 3, to: 2, text: 'Exact figures', reply: true }, { from: 2, to: 2, text: 'Drop findings with no source' }, { from: 2, to: 1, text: 'Findings and trace', reply: true }, { from: 1, to: 4, text: 'Record the run' }, { from: 0, to: 1, text: 'Accept or dismiss' }]} />
        </Panel>
        <Panel title="Financial recalculation">
          <Sequence title="Financial recalculation" desc="Saving an asset recalculates totals and returns an affected approval to draft." actors={['Person', 'Store', 'Automation', 'Financial engine', 'Audit history']} steps={[
            { from: 0, to: 1, text: 'Save asset value' }, { from: 1, to: 1, text: 'Check permission and schema' }, { from: 1, to: 4, text: 'Record before and after' }, { from: 1, to: 2, text: 'Run rules' }, { from: 2, to: 3, text: 'Compare fingerprint' }, { from: 3, to: 2, text: 'Inputs changed', reply: true }, { from: 2, to: 4, text: 'Approval invalidated' }, { from: 1, to: 0, text: 'New totals', reply: true }]} />
        </Panel>
        <Panel title="Implemented now and planned for production" pad={false}>
          <TableWrap><thead><tr><th className="th">Area</th><th className="th">Implemented in this build</th><th className="th">Future production</th></tr></thead><tbody>{TABLE.map(([a, b, c]) => <tr key={a}><td className="td min-w-40 align-top font-medium">{a}</td><td className="td min-w-64 align-top">{b}</td><td className="td min-w-64 align-top text-muted">{c}</td></tr>)}</tbody></TableWrap>
        </Panel>
      </div>
    </>
  );
}
