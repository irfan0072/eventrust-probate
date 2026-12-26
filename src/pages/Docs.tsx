import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Empty, Input, PageHeader, Panel } from '@/components/ui';
import { RULES } from '@/domain/automation';
import { ROLES } from '@/domain/permissions';
import { SPECIALISTS } from '@/ai/agents';
import { DISCLAIMER } from '@/ai/drafts';
import type { Role } from '@/domain/types';

const P = ({ children }: { children: ReactNode }) => <p className="mb-3 max-w-[72ch] last:mb-0">{children}</p>;
const UL = ({ items, ordered }: { items: ReactNode[]; ordered?: boolean }) => { const T = ordered ? 'ol' : 'ul'; return <T className={`mb-3 max-w-[72ch] space-y-1.5 pl-5 last:mb-0 ${ordered ? 'list-decimal' : 'list-disc'}`}>{items.map((x, i) => <li key={i}>{x}</li>)}</T>; };
const Code = ({ children }: { children: string }) => <pre className="mb-3 overflow-x-auto rounded-lg bg-evergreen px-4 py-3 text-[13px] leading-relaxed text-white last:mb-0"><code>{children}</code></pre>;
const L = ({ to, children }: { to: string; children: ReactNode }) => <Link to={to} className="link">{children}</Link>;

/** `terms` widens the filter beyond the title, because section bodies are JSX. */
const SECTIONS: { id: string; title: string; terms: string; body: ReactNode }[] = [
  { id: 'overview', title: 'Overview', terms: 'what is evertrust estate digital twin purpose', body: <>
    <P>EverTrust keeps the records of a probate estate in one place: people, assets, obligations, documents, tasks, filings, messages and projected distributions. These records are linked, so a change to one amount updates the totals, allocations, readiness, alerts and approvals that depend on it.</P>
    <P>The linked record set is the estate digital twin. The simulator works on a copy of it, so an executor can test a change without editing the estate.</P>
    <P>All people, estates, institutions and amounts in this demonstration are fictional.</P></> },
  { id: 'quick-start', title: 'Quick start', terms: 'begin demo tour first steps', body: <>
    <UL ordered items={[<>Open the <L to="/demo-user">executor demo</L>. No account is needed.</>, <>Open <L to="/cases/eleanor-whitmore">the Estate of Eleanor Whitmore</L> and read the next best action.</>, <>Run a review in <L to="/assistant?estate=eleanor-whitmore&tab=review">Avery</L> and open a source.</>, <>Load the <L to="/distributions?estate=eleanor-whitmore&tab=simulator&preset=property&amount=7500000">$75,000 property reduction</L> and compare the allocations.</>, <>Check what was recorded in <L to="/audit">Audit history</L>.</>]} />
    <P>The <L to="/judges">Judge Hub</L> has a guided version of this path.</P></> },
  { id: 'roles', title: 'Roles', terms: 'permissions attorney executor beneficiary administrator access', body: <>
    <UL items={(Object.keys(ROLES) as Role[]).map((r) => <><strong>{ROLES[r].label}</strong>: {ROLES[r].summary}.</>)} />
    <P>One permission map in <code>src/domain/permissions.ts</code> decides what each role can do. The store checks it on every write, and buttons read it to show whether they are available. Only the attorney can approve a distribution simulation.</P>
    <P>The role switcher is for evaluation. It is not production sign-in.</P></> },
  { id: 'workflows', title: 'Workflows', terms: 'distribution approval filing message document stages review', body: <>
    <UL items={[<><strong>Distribution:</strong> Draft, Review requested, Approved simulation. A review cannot be requested while a blocker remains. If a financial input changes later, the approval returns to Draft. No payment is ever made.</>, <><strong>Filing:</strong> Preparation, Internal review, Ready to file, Recorded as filed, Acknowledgement recorded. The last two steps need a reference that a person types in. EverTrust does not submit to any court.</>, <><strong>Message:</strong> Draft, In review, Simulated outbox. Approval is refused if the text appears to disclose another beneficiary&apos;s allocation. Nothing is sent.</>, <><strong>Document:</strong> Missing, Received, Reviewed. Each extracted field is accepted, edited or rejected by a person before it changes a record.</>]} /></> },
  { id: 'formulas', title: 'Formulas', terms: 'calculation distributable rounding largest remainder cents basis points readiness weights liquidity', body: <>
    <P>Money is stored as integer cents. Percentages are stored as integer basis points, where 10,000 is 100%.</P>
    <Code>{`distributable = included assets
              - liabilities
              - administration expenses
              - reserves          (never below zero)`}</Code>
    <P>Pending and disputed obligations are deducted in full. Excluded assets and assets with unresolved ownership are left out.</P>
    <P><strong>Rounding.</strong> Each share is rounded down to a whole cent. The remaining cents go to the largest remainders, with ties decided by record order. When shares total 100%, allocations equal the distributable amount exactly.</P>
    <P><strong>Liquidity.</strong> Liquid funds are included assets marked liquid. The page warns you when liquid funds, less all obligations, do not cover the projection.</P>
    <P><strong>Readiness.</strong> Document completeness 30%, financial verification 25%, deadline readiness 20%, beneficiary completeness 15%, human review 10%. Each part is the share of its checks that pass.</P></> },
  { id: 'agents', title: 'Agents', terms: 'avery orchestrator specialists intake evidence timeline financial communication governance trace', body: <>
    <P>Avery is the assistant. An orchestrator reads the question, picks the specialists, combines their results and attaches sources. Each specialist is a typed module that reads one estate.</P>
    <UL items={SPECIALISTS.map((a) => <><strong>{a.name}:</strong> {a.purpose}</>)} />
    <P>Every run records the module name, the records it read, its status, its duration and its result. A finding with no source is dropped. An administrator can disable a specialist, and the next run shows it as skipped.</P></> },
  { id: 'retrieval', title: 'Retrieval', terms: 'search bm25 citations passages knowledge base lexical', body: <>
    <P>Documents, knowledge articles, approved memory and messages are split into passages. The estate filter runs before ranking, so passages from another estate are never candidates.</P>
    <P>Ranking is lexical (BM25), with a small boost for matches in a title or heading. Answers link to the passages they used. If no passage scores well enough, Avery says that the evidence is insufficient. Semantic retrieval is not implemented.</P></> },
  { id: 'memory', title: 'Memory', terms: 'session case organization facts inspector correct clear', body: <>
    <UL items={[<><strong>Session memory</strong> holds the current conversation. It lets you ask a follow-up such as &quot;What about Noah?&quot; It is lost when the page reloads.</>, <><strong>Case memory</strong> holds approved facts and accepted findings for one estate.</>, <><strong>Organization memory</strong> holds preferences that apply to every estate.</>]} />
    <P>The <L to="/assistant?tab=memory">memory inspector</L> shows the source, date and approval status of each fact. You can correct or clear any of them, and each change is audited.</P></> },
  { id: 'automation', title: 'Automation', terms: 'rules triggers reminders tasks duplicate prevention', body: <>
    <P>Rules run after every saved change. Each result has a stable key, so running a rule again on the same data does not create a second task or finding.</P>
    <UL items={Object.values(RULES).map((r) => <><strong>{r.name}:</strong> when {r.trigger.charAt(0).toLowerCase() + r.trigger.slice(1)}, {r.action.charAt(0).toLowerCase() + r.action.slice(1)}.</>)} />
    <P>Administrators can switch rules off in <L to="/admin?tab=automation">Administration</L>. Recalculation and the percentage block stay on because they protect the approval gate.</P></> },
  { id: 'data-lifecycle', title: 'Data lifecycle', terms: 'storage retention export reset delete local', body: <>
    <UL ordered items={['The first visit creates synthetic records with dates relative to that day.', 'Each saved change is checked, applied, audited and written to localStorage in this browser.', 'You can export all records as JSON or the inventory as CSV.', 'A reset removes the stored data and creates a fresh synthetic set.']} />
    <P>Uploaded files are read in the browser. Only the extracted text is kept. See <L to="/data">Data governance</L> for each field and its sensitivity.</P></> },
  { id: 'security', title: 'Security', terms: 'controls consent injection privacy csv', body: <>
    <P>The main controls are the central permission check, input validation, file size limits, CSV formula protection, case-isolated retrieval, disclosure checks on messages, and treating document text as untrusted evidence.</P>
    <P>These checks run in the browser, so they demonstrate the design but do not protect real data. <L to="/security">Security and responsible AI</L> lists each control with its status.</P></> },
  { id: 'limitations', title: 'Limitations', terms: 'known limits not production legal advice scanned pdf', body: <>
    <UL items={['This public demo has no sign-in, and its records are not encrypted. Do not enter client information.', 'A private workspace with sign-in and server-side checks is built and passes tests in local emulators. It is not deployed and is not ready for client data.', 'Data stays in one browser. It does not sync, and clearing site data removes it.', 'Scanned PDFs are not read. Paste the text instead.', 'Extraction uses patterns, so unusual names or formats can be missed. A person must confirm each field.', 'Dates and filing milestones are entered by people. EverTrust does not work out legal deadlines.', 'No message, filing or payment leaves the application.']} />
    <P>{DISCLAIMER}</P></> },
  { id: 'setup', title: 'Setup', terms: 'install npm development environment node', body: <>
    <P>You need Node.js 20 or later.</P>
    <Code>{`npm install
npm run dev`}</Code>
    <P>No environment variable is required. To allow live model replies, set <code>AVERY_DEMO_ENABLED=true</code> and <code>ANTHROPIC_API_KEY</code> as server settings on a host that runs <code>api/avery.ts</code>. Never give it a <code>VITE_</code> prefix, because that would place it in the public bundle.</P>
    <P>Live replies also need an administrator to turn off local-only mode and record consent. If the provider is missing or fails, Local Rules answers.</P></> },
  { id: 'deployment', title: 'Deployment', terms: 'vercel netlify firebase hosting rewrites build', body: <>
    <Code>{`npm run build   # type check, then build to dist/`}</Code>
    <P>The repository includes configuration for Vercel, Netlify and Firebase Hosting. For Firebase, <code>firebase.demo.json</code> publishes only the public demo. Each host sends unknown paths to <code>index.html</code>, so direct links and refresh work. The optional model function runs on Vercel. The other two serve the static application in Local Rules mode.</P></> },
  { id: 'testing', title: 'Testing', terms: 'vitest unit tests e2e browser verification typecheck', body: <>
    <Code>{`npm run typecheck
npm test
npm run e2e            # needs the built site and Chrome
npm run emulators      # private workspace, local only
npm run e2e:private    # in a second terminal`}</Code>
    <P>Unit tests cover the calculations, rounding, approval gate, scenario isolation, automation, case isolation and extraction. The browser script checks the routes and the numbered claims. Actual results are on the <L to="/project">Project evidence</L> page.</P></> },
];

export default function Docs() {
  const [q, setQ] = useState('');
  const shown = useMemo(() => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return SECTIONS.filter((s) => w.every((x) => `${s.title} ${s.terms}`.toLowerCase().includes(x))); }, [q]);
  return (
    <>
      <PageHeader title="Documentation" sub="How EverTrust works, how to run it, and what it does not do." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <div className="no-print lg:sticky lg:top-20 lg:self-start">
          <Input label="Filter topics" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="For example, rounding" />
          <nav aria-label="Documentation sections" className="mt-3 flex gap-1 overflow-x-auto lg:block">
            {shown.map((s) => <a key={s.id} href={`#${s.id}`} className="block whitespace-nowrap rounded-md px-2.5 py-1.5 text-muted hover:bg-mint hover:text-ink">{s.title}</a>)}
          </nav>
        </div>
        <div className="min-w-0 space-y-4">
          {shown.map((s) => <div key={s.id} id={s.id} className="scroll-mt-20"><Panel title={s.title}>{s.body}</Panel></div>)}
          {!shown.length && <Panel><Empty title="No topic matches">Try a shorter word, such as memory or export.</Empty></Panel>}
        </div>
      </div>
    </>
  );
}
