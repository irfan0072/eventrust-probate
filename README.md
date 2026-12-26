# EverTrust

**Every estate. Every obligation. Clearly managed.**

EverTrust is a probate and estate administration workspace. It links the people, assets, obligations, documents, deadlines and messages of an estate, so changing one record updates every projection, alert and allocation that depends on it.

- Live demo: https://evertrust-probate.web.app
- Judge Hub: https://evertrust-probate.web.app/judges
- Feature claims: https://evertrust-probate.web.app/features
- Executor demo: https://evertrust-probate.web.app/demo-user
- Administrator demo: https://evertrust-probate.web.app/demo-admin
- Master Prompt: [MASTER_PROMPT.md](MASTER_PROMPT.md)

No login, payment, file or API key is needed. Every person, estate and amount is fictional.

## What it does

- Manages five sample estates with inventory, beneficiaries, tasks, court filings, documents and messages.
- Calculates the distributable estate in integer cents and allocates it with the largest-remainder method.
- Simulates changes on a copy. For example, a property that sells for $75,000 less moves the flagship estate from $1,100,000 to $1,025,000.
- Extracts names, amounts and dates from pasted text, TXT files and text PDFs, and shows the source sentence for each value.
- Runs an estate review with six specialist agents. Each finding links to its evidence.
- Blocks approval while shares, evidence or identity checks are incomplete, and cancels an approval when a figure changes.
- Records an audit history with before and after values, and exports it as CSV or JSON.

## Run it

You need Node.js 20 or later.

```bash
npm install
npm run dev
```

```bash
npm run build     # type check, then build to dist/
npm run preview   # serve dist/ at http://localhost:4173
```

## Configuration

No variable is required. Without a model credential the assistant uses **Local Rules**: deterministic extraction, retrieval, calculation and templates that run in the browser. The interface always shows the mode in use.

| Variable | Where | Purpose |
|---|---|---|
| `AVERY_DEMO_ENABLED` | Server only | `api/avery.ts` stays off unless this is `true`. |
| `ANTHROPIC_API_KEY` | Server only | Lets `api/avery.ts` call Claude. Never use a `VITE_` prefix. |
| `AVERY_MODEL` | Server only | Optional model ID. The default is `claude-opus-5-6`, which needs 30-day data retention. |
| `VITE_REPO_URL` | Build | Repository link shown on `/project`. |

To develop the optional model function on your own machine:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Live replies also need an administrator to turn off local-only mode and record consent. If the model is missing or fails, Local Rules answers. The model function has not been tested against a live credential.

## Architecture

```text
React pages
  -> store: permission check, schema validation, change on a copy, audit event, automation rules, save
       -> domain: finance, readiness, automation (pure functions)
       -> repository interface -> localStorage
  -> Avery orchestrator: intent, plan, case-filtered retrieval, six specialists, validation, trace
       -> optional server function (api/avery.ts)
```

| Path | Contents |
|---|---|
| `src/domain` | Types, financial engine, readiness, permissions, schemas and automation rules |
| `src/ai` | Extraction, PDF text, retrieval, drafts, agents, orchestrator and provider contract |
| `src/store`, `src/data` | Application state, repository and synthetic seed data |
| `src/pages`, `src/components` | Interface |
| `api` | Optional model function |
| `tests`, `e2e` | Unit tests and browser verification |

## Private workspace

A separate workspace for real teams lives at `/workspace`, with its own code, sign-in, server API and database. It never reads or imports demo records. On the public site it stays closed, because no private project is configured.

| Path | Contents |
|---|---|
| `src/private` | Sign-in and workspace screens, loaded only on private routes |
| `functions/src` | API, permission matrix, domain services and database access |
| `functions/test`, `e2e/private.mjs` | Service tests and a browser journey |
| `scripts` | Emulators, first administrator and recovery test |

Run it on your own machine (Java 17 and the Firebase CLI are needed):

```bash
cd functions && npm install && cd ..
npm run emulators
npm run e2e:private     # in a second terminal
npm run test:emulator   # service tests against the Firestore emulator
npm run test:recovery   # direct access refused, backup and restore
```

See [docs/upgrade/SETUP.md](docs/upgrade/SETUP.md) for production steps and [docs/upgrade/QA_REPORT.md](docs/upgrade/QA_REPORT.md) for what was checked.

## Test

```bash
npm run typecheck
npm test
npm run build && npm run preview
npm run e2e                                   # in a second terminal; needs Google Chrome
node e2e/verify.mjs https://your-site.example # check a deployed site
```

`e2e/verify.mjs` checks the twelve claims, every mandatory route at desktop and phone width, persistence, downloads, PDF extraction, the approval gate, role restrictions and internal links. Add `--write` to record the results shown on `/project`.

## Deploy

Configuration is included for Firebase Hosting, Vercel and Netlify. Each sends unknown paths to `index.html`.

```bash
npm run build && firebase deploy --config firebase.demo.json --only hosting --project your-project-id
```

`firebase.demo.json` publishes the public demo only. `firebase.json` also describes the private API and must not be deployed before the steps in [docs/upgrade/SETUP.md](docs/upgrade/SETUP.md) are complete. `api/avery.ts` runs on Vercel. The other hosts serve the static application in Local Rules mode.

## Limitations

- The public demo has no sign-in and does not encrypt records. Its roles demonstrate permissions in the browser and do not secure a server.
- The private workspace passes its tests in local emulators only. It is not deployed and is not ready for client data.
- Data stays in one browser. Clearing site data removes it.
- Scanned PDFs are not read.
- Extraction uses patterns and can miss unusual formats. A person must confirm each field.
- Messages, filings and distributions are simulated. Nothing is sent, filed or paid.
- No certification, compliance status or data residency is claimed.

EverTrust provides administrative assistance and illustrative financial projections. Legal decisions require qualified professional review.
