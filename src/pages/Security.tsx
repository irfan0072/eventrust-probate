import { useEffect, useState } from 'react';
import { providerStatus, type ProviderStatus } from '@/ai/provider';
import { DISCLAIMER } from '@/ai/drafts';
import { Badge, LinkButton, Notice, PageHeader, Panel, Select, TableWrap, type Tone } from '@/components/ui';
import { repository } from '@/data/repository';
import { useApp } from '@/store/store';

const STATUSES = ['Implemented', 'Demonstrated', 'Requires Infrastructure', 'Planned'] as const;
type Status = (typeof STATUSES)[number];
const TONE: Record<Status, Tone> = { Implemented: 'good', Demonstrated: 'info', 'Requires Infrastructure': 'gold', Planned: 'neutral' };
const CONTROLS: [string, string, string, string, Status][] = [
  ['Role permissions', 'Limit what each role can view and change', 'One permission map, checked in the store on every write', 'Switch to Executor and open Administration', 'Demonstrated'],
  ['Production sign-in', 'Prove who the user is', 'Built and tested in local emulators. Not deployed. The demo stays public', 'npm run e2e:private', 'Requires Infrastructure'],
  ['Server-side authorization', 'Stop a modified browser from bypassing checks', 'Built and tested in local emulators. Not deployed', 'npm run test:emulator', 'Requires Infrastructure'],
  ['Case-isolated retrieval', 'Keep one estate out of another estate\'s answers', 'The estate filter runs before passages are ranked', 'Ask about Margaret Chen while in Eleanor\'s estate', 'Implemented'],
  ['Human approval', 'Keep decisions with people', 'Messages and distributions need a review step. Changed figures return approvals to draft', 'Edit an asset after requesting review', 'Implemented'],
  ['Allocation privacy', 'Stop a message from disclosing another person\'s share', 'A disclosure check blocks approval of flagged text', 'Add another beneficiary\'s amount to a message', 'Implemented'],
  ['Embedded instruction defence', 'Stop a document from directing the system', 'Document text is evidence only. Suspicious passages are flagged and left out of answers', 'Add the sample with embedded instructions', 'Implemented'],
  ['Input validation', 'Reject malformed records', 'Zod schemas run before each save of a core record', 'Enter a negative amount', 'Implemented'],
  ['File limits', 'Reduce risk from uploads', 'TXT and text PDF only, 3 MB, 60 pages. PDF script evaluation is off', 'Upload an unsupported file type', 'Implemented'],
  ['Safe output', 'Prevent script injection', 'React escapes text. No page inserts raw HTML from records', 'Save a note that contains HTML tags', 'Implemented'],
  ['Safe CSV export', 'Prevent spreadsheet formulas from running', 'Cells that begin with a formula character are prefixed', 'Name an asset "=1+1" and export', 'Implemented'],
  ['Secret management', 'Keep provider keys out of the browser', 'The key is read only by the server function', 'Search the built files for a key', 'Implemented'],
  ['Consent for external processing', 'Keep data local unless a person agrees', 'Local-only is the default. External replies need consent and a configured provider', 'Read the panel above', 'Implemented'],
  ['Model reply validation', 'Reject unsupported statements', 'Replies must cite known sources. Figures must exist in the supplied facts', 'Needs a configured provider', 'Requires Infrastructure'],
  ['Audit history', 'Show who changed what', 'Before and after values, with no edit or delete in the interface', 'Change a record and open Audit history', 'Demonstrated'],
  ['Tamper-proof audit log', 'Preserve evidence against the device owner', 'Private log is append-only in the tested service, not deployed. Demo browser storage can be edited', 'Not applicable', 'Requires Infrastructure'],
  ['Encryption at rest', 'Protect stored records', 'Not built. localStorage is not encrypted', 'Not applicable', 'Requires Infrastructure'],
  ['Automatic retention', 'Delete records after a set period', 'The preference is stored. Deletion is not automatic', 'Not applicable', 'Planned'],
  ['Independent security test', 'Find weaknesses before real use', 'Not carried out', 'Not applicable', 'Planned'],
];
export default function Security() {
  const { settings } = useApp(), [p, setP] = useState<ProviderStatus | null>(null), [f, setF] = useState('All statuses');
  useEffect(() => { let live = true; void providerStatus().then((x) => live && setP(x)); return () => { live = false; }; }, []);
  const external = !settings.localOnly && settings.externalConsent, active = external && !!p?.available, rows = CONTROLS.filter((c) => f === 'All statuses' || c[4] === f);
  const facts: [string, string][] = [
    ['Storage location', repository.location],
    ['Active processing mode', active ? 'Live AI, with Local Rules as fallback' : 'Local Rules'],
    ['Model provider', p === null ? 'Checking' : p.available ? `Configured (${p.model})` : 'Not configured on this deployment'],
    ['External processing', external ? (active ? 'On, with recorded consent' : 'Allowed, but no provider is available') : 'Off'],
    ['Local-only mode', settings.localOnly ? 'On' : 'Off'],
  ];
  return (
    <>
      <PageHeader title="Security and responsible AI" sub="What protects data in this build, what is only demonstrated, and what production use would need." actions={<><LinkButton to="/data">Export or delete data</LinkButton><LinkButton to="/admin">Change processing settings</LinkButton></>} />
      <div className="space-y-5">
        <Notice tone="gold" title="Use synthetic data only">This public demo has no sign-in and does not encrypt stored records. Do not enter real client information.</Notice>
        <Panel title="Data processing status"><dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">{facts.map(([k, v]) => <div key={k}><dt className="text-[13px] text-muted">{k}</dt><dd className="font-medium" aria-live="polite">{v}</dd></div>)}</dl>
          <p className="mt-4 max-w-[72ch] text-muted">If external processing is on, the server function receives only the question, the calculated facts and the cited passages. It does not receive the full estate.</p></Panel>
        <Panel title="Controls matrix" pad={false} aside={<Select hideLabel label="Filter by status" value={f} onChange={(e) => setF(e.target.value)} options={['All statuses', ...STATUSES]} />}>
          <TableWrap><thead><tr>{['Control', 'Purpose', 'Implementation', 'How to check', 'Status'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead><tbody>{rows.map(([a, b, c, d, st]) => <tr key={a}><td className="td align-top font-medium">{a}</td><td className="td align-top">{b}</td><td className="td align-top">{c}</td><td className="td align-top text-muted [overflow-wrap:anywhere]">{d}</td><td className="td align-top"><Badge tone={TONE[st]}>{st}</Badge></td></tr>)}</tbody></TableWrap>
          <p className="px-4 py-3 text-muted">Implemented: works in this build. Demonstrated: works, but a person who controls the browser can bypass it. Requires Infrastructure: needs a server or provider. Planned: not started.</p>
        </Panel>
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Responsible AI"><ul className="list-disc space-y-2 pl-5">
            <li>Avery does not decide who is entitled to anything, file with a court or move money.</li><li>Each finding names its source records. A finding without a source is dropped.</li><li>Avery says when the evidence is insufficient. It does not state law or work out legal deadlines.</li><li>Amounts come from the deterministic engine, not from a model.</li><li>Every answer shows its processing mode. Local Rules output is never labelled as model output.</li><li>The trace shows modules, records, durations and results. It does not claim to show hidden reasoning.</li><li>A person confirms each extracted field, message and distribution review.</li></ul></Panel>
          <Panel title="Known limitations"><ul className="list-disc space-y-2 pl-5">
            <li>Permission checks run in the browser. They show the design, but they do not protect data from the person using the device.</li><li>localStorage is readable by anyone with access to this browser profile.</li><li>Pattern checks for disclosures and embedded instructions can miss unusual wording. Human review is still needed.</li><li>The rate limit on the optional server function applies to each instance only.</li><li>No certification, compliance status or data residency is claimed.</li></ul></Panel>
        </div>
        <Notice tone="info">{DISCLAIMER}</Notice>
      </div>
    </>
  );
}
