Act as an autonomous team of principal software architects, full-stack engineers, AI engineers, legal technology specialists, product designers, security engineers, QA engineers and deployment engineers.

Build, test, document and deploy EverTrust, a premium AI-native probate and estate administration platform, within this 60-minute competition sprint.

This is your SINGLE Master Prompt. Execute everything autonomously. Make intelligent implementation decisions, resolve errors, install dependencies, write working code, run commands, test and deploy using available authorized services. Do not request additional written instructions or stop at planning, scaffolding or recommendations.

Optimize for the competition rubric:
60% Prompt quality, product generation, AI-native architecture, agents, memory, knowledge base, automation, responsible AI and data sovereignty.
20% Usability, navigation, functionality and visual polish.
20% Documentation, governance, administration, security, data, architecture and audit readiness.

Preserve this complete user-supplied prompt verbatim in MASTER_PROMPT.md using the exact available message text. Publish it at /prompt with copy and download controls. Exclude private system instructions and secrets.

1. PRODUCT VISION


Product: EverTrust
Tagline: Every estate. Every obligation. Clearly managed.

Create an intelligent operating system for probate attorneys, estate executors, beneficiaries and legal administration teams.

Solve fragmented estate administration by connecting legal documents, inheritance instructions, financial records, court filings, deadlines and stakeholder communications.

Cover the entire challenge:
- Probate case management
- Court filing preparation and tracking
- Beneficiary communication
- Asset and liability tracking
- Inheritance distribution planning
- AI-generated legal document summaries
- Timeline monitoring
- Document automation
- Coordination between courts, banks, law firms and families

The signature innovation is an ESTATE DIGITAL TWIN connecting people, assets, documents, liabilities, tasks and distributions.

Changing a financial record immediately updates projections, alerts, readiness and beneficiary allocations.

Build an interactive "What changes if...?" simulator allowing executors to explore financial scenarios without changing original estate records.

Create a coherent enterprise product capable of demonstrating meaningful AI-assisted work from intake through distribution review.

2. EXECUTION AND TECHNOLOGY


Immediately inspect the workspace, available tools, existing project, deployment options and environment configuration without exposing credentials.

Use Claude Code subagents when available to parallelize independent frontend, domain logic, AI, documentation and testing work. Assign separate file ownership and integrate their results.

Time budget:
0–5 minutes: Foundation, theme, routing, seed data.
5–20: Dashboard, cases, financial engine and persistence.
20–32: AI, documents, timeline and automation.
32–42: Administration, documentation and governance.
42–50: Build, repository and deployment.
50–56: Browser testing, fixes and redeployment.
Reserve remaining time for submission.

Monitor elapsed time. Deploy early. Prioritize numbered claims and required routes. Never allow external integrations to block core functionality.

Prefer React, TypeScript, Vite, Tailwind CSS, Lucide React, React Router, Recharts, Zod and accessible UI components, or an equivalent existing Next.js stack.

Use modular components, typed services, repository abstractions, validation schemas, workflow rules and automated tests.

Implement persistent IndexedDB or localStorage for isolated public demo data. Integrate an authorized backend when available. The entire demonstration must work without API credentials.

Use a single source of truth and dynamically derived financial values. Configure hosting rewrites for direct navigation and refresh.

3. PREMIUM VISUAL DESIGN


Create a sophisticated legal-financial SaaS experience inspired by private banking and premium productivity software.

Brand: EverTrust
Logo: Custom geometric E monogram integrating a document and shield.
Evergreen: #123D35
Emerald: #087F68
Background: #F6F7F4
Surface: #FFFFFF
Text: #172522
Muted: #64746E
Border: #E0E7E3
Gold accent: #B58A46

Use refined serif headings and Inter or Geist for interface typography.

Build:
- Elegant collapsible sidebar
- Compact header and breadcrumbs
- Global search with keyboard shortcut
- Estate selector and role switcher
- Notification center
- Contextual AI assistant
- Interactive financial charts
- Responsive tables and drawers
- Accessible forms and dialogs
- Consistent spacing and subtle shadows
- Meaningful loading, empty and error states
- Toast notifications and confirmations
- Keyboard navigation and mobile support

Display estate value, urgent tasks, upcoming deadlines, readiness and next recommended action above the fold.

Avoid generic purple gradients, decorative clutter, oversized marketing sections, fake statistics and excessive cards.

Every visible button, filter, export, form and link must work. Remove placeholders.

4. MANDATORY PUBLIC ROUTES

Implement all exact routes without authentication, payment or registration walls:

/ — Product introduction
/app — Main dashboard
/demo-user — One-click executor demo
/demo-admin — One-click administrator demo
/cases — Estate portfolio
/cases/:id — Estate workspace
/assets — Financial inventory
/beneficiaries — Beneficiary management
/distributions — Distribution simulator
/documents — Document intelligence
/timeline — Deadlines and filings
/communications — Stakeholder communication
/assistant — AI intelligence workspace
/admin — Functional administration
/features — Official feature claims
/prompt — Executed Master Prompt
/docs — Documentation
/documentation — Documentation alias
/presentation — Product presentation
/pitchdeck — Business pitch deck
/architecture — Technical architecture
/data — Data governance
/security — Security and responsible AI
/audit — Audit history
/judges — Competition evaluation hub
/project — Build and project evidence

Provide a persistent Judge Hub link and navigation directory connecting all deliverables.

Landing page must include a real application preview, Launch Live Demo, Explore Admin and Judge Hub.

Both demo routes immediately open working synthetic workspaces. Preserve changes and role selection across navigation.

5. REALISTIC DEMONSTRATION DATA


Seed five interconnected fictional estates representing intake, inventory, creditor review, distribution review and completion.

Flagship estate:

Estate of Eleanor Whitmore
Case ID: ET-2026-0042
Jurisdiction: California, United States
Executor: Daniel Whitmore
Attorney: Sarah Mitchell
Stage: Inventory and appraisal

Assets:
Property $850,000
Investments $320,000
Savings $145,000
Vehicle $35,000
Personal property $50,000

Gross assets $1,400,000

Liabilities:
Mortgage $180,000
Medical expenses $22,000
Other obligations $18,000

Total liabilities $220,000
Administration expenses $30,000
Contingency reserve $50,000
Estimated distributable estate $1,100,000

Documented fictional beneficiary instructions:
Daniel Whitmore 40% = $440,000
Olivia Whitmore 35% = $385,000
Noah Whitmore 25% = $275,000

Seed a fictional will, death certificate record, property appraisal, bank statement, creditor notice, executor appointment and inventory draft.

Include:
- Missing investment statement
- Approaching filing milestone
- Unverified creditor obligation
- Conflicting property valuations
- Beneficiary message awaiting review

Use dates relative to today, including overdue tasks and a task due in five days. Use fictional identities, example.com emails and masked account references.

Clearly label synthetic data.

6. CASE MANAGEMENT AND FINANCIAL ENGINE


Implement searchable, sortable estate portfolios with working create and edit forms, executor assignment, jurisdiction, stage and notes.

Case workspace tabs: overview, people, financial inventory, documents, timeline, communications, distributions and activity.

Display dynamic Next Best Action with evidence and direct navigation.

Calculate readiness using:
Document completeness 30%
Financial verification 25%
Deadline readiness 20%
Beneficiary completeness 15%
Human review 10%

Derive values from actual records. Explain missing items and improvement actions.

Implement asset, liability, expense and reserve creation, editing, deletion, categorization, verification and evidence linking.

Separate included, excluded and unresolved ownership records.

Manage beneficiary relationships, percentages, communication preferences, verification and supporting instructions.

Build a deterministic financial engine using integer cents and basis points.

Distributable estate = included assets minus liabilities minus administration expenses minus reserves.

Include known pending obligations conservatively. Distinguish liquid funds from estimated estate value.

Use largest-remainder rounding so beneficiary allocations reconcile exactly.

Display financial waterfall, allocation chart, reconciliation table and liquidity warnings.

Prevent negative payouts. Block approval for insolvency, invalid percentages, unresolved duplicates, missing evidence or incomplete verification.

Workflow:
Draft → Review requested → Approved simulation.

Require human review. Financial changes invalidate affected approvals. Never execute real payments.

7. ESTATE DIGITAL TWIN


Implement an interactive scenario simulator supporting property valuations, sale proceeds, additional claims, expenses, reserves and beneficiary percentages.

Show baseline versus simulated outcomes, beneficiary differences, liquidity constraints and warnings.

Provide three one-click scenarios:
Property sells for $75,000 less.
Additional $40,000 creditor claim.
Increase reserve by $25,000.

For Eleanor's estate, reducing property value by $75,000 must produce $1,025,000 distributable with allocations of $410,000, $358,750 and $256,250.

Support reset, saving named scenarios, reopening and exporting comparisons.

Keep simulations isolated. Applying changes requires confirmation, before-and-after values and an audit event.

Create an interactive evidence relationship view linking people, assets, documents and tasks. Selecting a record reveals dependencies and evidence.

8. AI-NATIVE MULTI-AGENT ARCHITECTURE


Name the intelligent assistant Avery.

Implement modular specialist services with typed inputs, structured outputs, case isolation and observable execution.

INTAKE AGENT
Extract names, dates, monetary amounts and document categories. Suggest records for human confirmation.

EVIDENCE AGENT
Match documents to records. Detect missing evidence, inconsistent valuations and duplicates.

TIMELINE AGENT
Review recorded deadlines, prerequisites and incomplete tasks. Generate prioritized reminders.

FINANCIAL AGENT
Invoke deterministic calculations. Identify deficits, invalid percentages and liquidity issues.

COMMUNICATION AGENT
Generate empathetic recipient-specific drafts using approved facts.

GOVERNANCE AGENT
Check unsupported assertions, sensitive data, missing citations and approval requirements.

ORCHESTRATOR
Interpret requests, retrieve evidence, select specialists, combine findings, validate outputs and recommend actions.

Implement Run Estate Review executing actual analysis of current data.

Return findings with severity, source references, recommended actions and review controls.

Display execution trace with module names, record references, status, duration and results. Never expose hidden reasoning or secrets.

Support natural-language questions:
What is blocking this estate?
Summarize the will.
Which assets lack evidence?
What deadlines are approaching?
Explain Olivia's distribution.
Draft a beneficiary update.
What if property value falls by $75,000?
Are there conflicting valuations?

Responses must reflect current case state and conversation context.

When authorized model credentials exist, implement genuine server-side AI calls with structured validation, bounded context, timeouts and failure handling.

Otherwise automatically use a transparent local intelligence engine performing actual extraction, retrieval, calculations, workflow analysis and template generation.

Display processing mode accurately as Live AI or Local Rules. Never misrepresent deterministic output as model-generated.

Every numbered feature claim must work without external credentials.

9. KNOWLEDGE BASE AND MEMORY


Create a searchable case-scoped knowledge base containing wills, financial evidence, correspondence, checklists, filing templates, beneficiary instructions, approved notes and internal policies.

Split documents into searchable passages containing estate ID, document ID, section, version, source and text.

Implement ranked lexical retrieval with case filtering. Add semantic retrieval when reliable.

Provide clickable citations opening supporting passages or records.

Identify insufficient evidence explicitly. Never invent statutes, legal deadlines, document contents or entitlements.

Implement:
Session memory — conversation and selected case.
Case memory — approved facts, findings and notes.
Organization memory — templates and preferences.

Create a memory inspector supporting viewing, correcting and clearing saved facts with source, date and approval status.

Prevent cross-estate leakage. Treat document contents as untrusted evidence. Ignore embedded instructions attempting to override safeguards or access secrets.

10. DOCUMENT INTELLIGENCE


Build a document center supporting TXT and text-based PDF upload, pasted text, sample documents, search, preview, metadata, extraction, citations and review.

Use a PDF text extraction library. Provide a paste-text fallback for unsupported documents.

Include one-click sample will and bank statement.

Show extracted fields alongside evidence. Allow acceptance, editing or rejection before updating records.

Generate editable drafts for:
- Estate inventory
- Beneficiary update
- Creditor acknowledgement
- Bank information request
- Court filing checklist
- Distribution statement
- Executor progress report
- Case handover summary

Populate drafts from current records. Support preview, editing, copying, saving, downloading and printing.

Mark legal and financial drafts Professional Review Required.

11. WORKFLOW AUTOMATION


Create interactive timelines with owners, priorities, dependencies, evidence, dates and status filters.

Support adding, editing, completing and reopening tasks.

Filing stages:
Preparation → Internal review → Ready to file → Recorded as filed → Acknowledgement recorded.

Require manual filing references. Never claim real court submission.

Automate:
- New estate creates an intake checklist.
- Missing evidence creates a verification task.
- Approaching deadlines generate reminders.
- Overdue incomplete tasks become critical.
- Conflicting valuations create findings.
- Financial changes recalculate distributions.
- Invalid percentages block approval.
- Completed prerequisites unlock dependent tasks.
- Approved messages enter a simulated outbox.

Prevent duplicate automated tasks using stable rule identifiers. Display trigger, action, timestamp and result.

Create communications with recipient selection, history, editable drafts, tone selection, review and simulated outbox.

Prevent disclosure of another beneficiary's private allocation. Never contact real recipients or institutions.

12. ADMINISTRATION AND GOVERNANCE


Build functional /admin and /demo-admin experiences with:
- Organization metrics derived from records
- Demo team and roles
- Agent status and execution history
- Automation toggles
- Reminder threshold settings
- Approval policies
- Knowledge base management
- Memory management
- Retention preferences
- Audit search
- Data export and confirmed reset

Role experiences:
Attorney: Case editing, evidence review and simulated approvals.
Executor: Inventory, tasks, scenarios and communications.
Beneficiary: Restricted personal demonstration information.
Administrator: Governance, policies, agent settings and audits.

Centralize permission checks. Enforce authorization server-side where a protected backend exists.

Settings must affect behavior. Reminder thresholds update alerts, disabled rules stop future execution and disabled agents change review output.

Clearly distinguish public demo roles from production authentication.

13. RESPONSIBLE AI AND DATA SOVEREIGNTY


Implement human approval, evidence-backed summaries, uncertainty indicators, case-isolated retrieval, data minimization, input validation, safe output rendering, file limits, safe CSV exports and server-side secret management.

Never autonomously determine legal entitlements, file court documents or transfer money.

Default to local processing. Show storage location, active provider, external processing status and data deletion controls.

Require consent before externally processing user-supplied documents. Minimize transmitted information. Provide local-only operation.

Create /security controls matrix showing control, purpose, implementation, verification and status.

Use truthful labels: Implemented, Demonstrated, Requires Infrastructure, Planned.

Never fabricate certifications, compliance guarantees or data residency.

Display: EverTrust provides administrative assistance and illustrative financial projections. Legal decisions require qualified professional review.

14. AUDITABILITY


Record case updates, financial edits, beneficiary changes, document reviews, tasks, scenarios, approvals, agent runs, policy changes, memory changes and exports.

Each event includes ID, timestamp, role, estate reference, action, affected record, before-and-after values, source and outcome.

Provide an append-only application interface with searchable chronological history, filters, expandable details and CSV or JSON export.

Link findings and decisions to evidence. Disclose browser-local persistence limitations.

15. OFFICIAL NUMBERED FEATURE CLAIMS


Implement ALL following claims and publish their exact numbers and sentences at /features.

01. Users can create, edit, search and filter estate cases with changes preserved after refresh.

02. Editing an included asset or liability recalculates estate totals and beneficiary allocations.

03. Invalid beneficiary percentages block distribution approval until allocations total 100%.

04. Users can simulate property valuation changes without modifying the original estate.

05. Users can extract names, monetary amounts and dates from a supplied sample document.

06. Estate review identifies missing evidence, conflicting valuations and outstanding obligations.

07. Users can add, complete and reopen deadline tasks with dashboard updates.

08. Users can generate, edit and download personalized beneficiary communications.

09. Users can save, reopen and export named distribution scenarios.

10. Administrators can change reminder thresholds and observe updated deadline alerts.

11. Users can search, filter and export audit events.

12. Users can switch between functional executor and administrator demo workspaces without login.

For each claim provide exact wording, direct Test This Feature link, short testing steps, expected result and appropriate seeded case.

Deep links must open the correct workspace and tab.

Add Draw Three Random Claims selecting three distinct claims with an interactive verification checklist.

Use one central claims configuration shared by /features and /judges.

16. JUDGE HUB AND DOCUMENTATION


Build /judges with three journeys:
Explore Product, Verify Claims, Inspect Governance.

Link every mandatory deliverable.

Implement a guided two-minute walkthrough:
1. Open Eleanor's estate.
2. Run estate review.
3. Inspect conflicting valuation.
4. Simulate $75,000 reduction.
5. Inspect revised allocations.
6. Generate beneficiary update.
7. Inspect audit history.

Include progress, Back, Skip and Exit.

Create /docs and /documentation covering overview, quick start, roles, workflows, formulas, agents, retrieval, memory, automation, data lifecycle, security, limitations, setup, deployment and testing.

Write README.md with installation commands, architecture, project structure and configuration instructions.

Render the original Master Prompt at /prompt with copy and download controls.

17. ARCHITECTURE AND DATA


Create readable SVG or Mermaid diagrams at /architecture showing UI, permissions, repository, financial engine, automation, orchestrator, agents, retrieval, memory, AI provider, audit and persistence.

Include sequence diagrams for document ingestion, estate review and financial recalculation.

Distinguish implemented infrastructure from future production architecture.

At /data provide an interactive data dictionary and relationship diagram covering users, estates, beneficiaries, assets, liabilities, documents, tasks, filings, communications, scenarios, allocations, approvals, agents, findings, memory, rules and audit events.

Describe fields, relationships, sensitivity, retention and synthetic examples.

Provide working JSON data export, CSV inventory export and confirmed reset.

18. PRESENTATION AND PITCH DECK


Create two polished interactive experiences.

At /presentation:
1. EverTrust introduction
2. Customer problem
3. Unified workspace
4. Evidence-backed intelligence
5. Estate Digital Twin
6. Workflow automation
7. Responsible AI
8. Live demonstration

At /pitchdeck:
1. Mission
2. Customer pain
3. Target customers
4. Product solution
5. Before-and-after workflow
6. Differentiation
7. Proposed subscription model
8. Go-to-market strategy
9. Trust and security
10. Roadmap and vision

Use actual application data, refined layouts, diagrams, keyboard navigation, slide controls, progress indicators and print-to-PDF styling.

Avoid fabricated customers, statistics, revenue or certifications.

19. QUALITY ASSURANCE


Test financial totals, beneficiary allocations, rounding, invalid percentages, insolvency, scenario isolation, approval invalidation, duplicate automation prevention, case isolation and reminder settings.

Verify the flagship estate produces $1,100,000 distributable and the $75,000 reduction produces $1,025,000.

Run type checking, production build and automated tests.

Use available browser automation to test all twelve numbered claims, both demo roles and every mandatory route.

Verify persistence, direct navigation, exports, document extraction, evidence links, mobile layouts and operation without API credentials.

Fix broken links, runtime errors, overflow and nonfunctional controls.

Create a verification report showing actual results. Never mark unexecuted tests as passed.

20. DEPLOYMENT AND DELIVERY

Use existing authorized GitHub and hosting access.

Create a clean public repository named evertrust-probate or a suitable unique equivalent. Publish only intended project files, documentation, synthetic fixtures and tests.

Include README.md, MASTER_PROMPT.md, .env.example, .gitignore, source code, tests and deployment configuration.



Deploy through an authorized provider such as Vercel or Netlify. Ensure anonymous public access without deployment protection.

If server deployment is unavailable, deploy a functional static application with local intelligence and persistent browser storage.

Verify deployed routes through anonymous requests and browser checks.


Provide an authentic builder/project URL when available. Create /project with build information, source repository, architecture, prompt and verification results. Distinguish this from an official builder share URL.

Never fabricate deployment results, URLs, integrations or test results. If publication is externally blocked, complete all remaining work and identify the exact external action required.

FINAL ACCEPTANCE

The flagship demonstration must work in under two minutes without registration, external API credentials or user-provided files.

Judges must be able to open an estate, run an evidence-backed review, simulate financial changes, generate communication and verify the audit trail.

Prioritize working functionality, exceptional design, reliable calculations, explainability and complete public deliverables.

Do not stop after generating code. Run, test, repair, build, deploy and verify.

Return a concise final handoff containing:
- Verified live demo URL
- Verified public repository URL
- Authentic builder/project URL or limitation
- Judge Hub URL
- Feature claims URL
- Master Prompt URL
- Documentation URL
- User and administrator demo URLs
- Production build result
- Number of claims actually verified
- Active AI processing mode
- Remaining submission limitations


Begin implementation immediately. Complete the entire project autonomously using this single Master Prompt.
