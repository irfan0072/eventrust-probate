# QA report

Date: 2026-12-26. Branch: `upgrade/private-workspace`. Code commit: `e75afe0`. Build fingerprint: `a5996f3aa7f1` (SHA-256 of all files in `dist`, shortened).

This upgrade was made with a separate follow-up instruction after the sprint. `MASTER_PROMPT.md`, the twelve claim sentences and their links are unchanged from commit `8558651`. The owner released the application code of this upgrade during the final checks: commit `2af6a49` on the public `main` branch at 18:10, and the live site at 18:11. The upgrade session did not push or deploy.

## Verdict

| Decision | Verdict | Reason |
|---|---|---|
| Competition demo | **GO** | Every demo check passes on the final build and on the live site |
| Real client data | **NO-GO** | The private service has only run in local emulators. See Blockers |

## Automated checks on the final build

| Check | Result |
|---|---|
| Type check and build | Pass |
| Unit and service tests in memory | 114 of 114 |
| Service tests on the Firestore emulator | 45 passed, 2 skipped (they inject storage failures, which only the in-memory store can do) |
| Twelve claims, each in a clean browser | 12 of 12 |
| Routes at 1360 px and 390 px | 26 of 26 |
| Other demo checks | 16 of 16, up from 10 at the start |
| Private browser journey with five fictional people and two organizations | 23 of 23 |
| Direct database and file access, signed out and signed in | Refused, 12 of 12 attempts |
| Backup and restore in a disposable emulator database | 132 records and 11 files, matching SHA-256 |
| Layout at 360, 390, 720, 768, 1024 and 1440 px | 474 screens, 0 findings |

The layout check looks for sideways scrolling, cut tables, controls outside the page, buttons without a name, buttons under 24 px on phones, missing or repeated main headings, and page errors. 720 px stands for 200% zoom on a 1440 px screen.

**Judge walkthrough:** 103 seconds, estimated. Method: 3.1 s measured machine time, 160 words at 200 words a minute, and 13 actions at 4 s each. No person was timed.

**Random claims:** claims 01, 03 and 10 were drawn and passed in one session with no reset. All twelve also passed in one session in a shuffled order. Each run draws again.

## Live site after the owner's release

Checked at https://evertrust-probate.web.app after 18:11 on 2026-12-26. The application source is the same as in `e75afe0`. The bundle was built separately, so its fingerprint differs.

| Check | Result |
|---|---|
| Claims, routes and other checks | 12 of 12, 26 of 26, 16 of 16 |
| Layout check on main screens at 1440 and 390 px | 24 screens, 0 findings |
| Private addresses | One closed message, no form |
| Private API | Not present. `/api/v1/me` returns the public page |
| Keys in the main and private bundles | None found |

## Screens examined by eye

All 79 demo screens at 1440 and 390 px, including every slide of both decks, and all 30 private screens at 1280 and 390 px, were opened and inspected. Selected screens were inspected at 360, 720, 768 and 1024 px. Print previews of both decks and four pages were inspected. After the last repairs, every screen was captured again. A pixel comparison found the changed ones, and representative changed screens were inspected again. The remaining differences were timestamps and generated test addresses.

Samples are in [evidence](evidence). The full set is written to `e2e/shots` and is not committed.

## Expected and actual figures

| Case | Worked out by hand | Shown |
|---|---|---|
| Eleanor, distributable | 1,400,000 − 220,000 − 30,000 − 50,000 = 1,100,000 | $1,100,000 |
| Eleanor, shares 40/35/25 | 440,000 / 385,000 / 275,000 | Same |
| Eleanor, property −75,000 | 1,025,000: 410,000 / 358,750 / 256,250 | Same |
| Private estate, 1,000,000.01 − 100,000 at 50/30/20 | 900,000.01: 450,000.01 / 270,000.00 / 180,000.00 | Same on Finances, approval, estates list, portal and export |
| Same estate, account lowered to 925,000.01 | 825,000.01: 412,500.01 / 247,500.00 / 165,000.00 | Same |

## Defects found and repaired

| # | Where | Problem | Repair | Guard |
|---|---|---|---|---|
| 1 | Approval, demo | One person could request and approve by switching role; some later edits did not end an approval | Approval is tied to a snapshot of all inputs and to two people | `tests/approval.test.ts` |
| 2 | `/admin`, direct visit | No clear way in for a first visitor | One labelled button opens the sample view | `admin` check |
| 3 | Private sign-in | Sign-in froze after a phone was added | New verifier for each request | Private journey |
| 4 | Private forms | After a conflict, an open form kept sending the old version | The form uses the latest version | Private journey |
| 5 | Private sign-out | The browser tab kept the estate name | Title and screen are cleared | Private journey |
| 6 | Private readiness | A new, empty estate scored 85 | Empty groups score 0 | Unit test |
| 7 | Walkthrough, step 3 | An open panel covered the Next button and the text did not say to close it | New wording | `timed` check |
| 8 | Claims 02 then 04 | Claim 02 left a changed value, so claim 04 showed other figures than expected | Claim 02 now restores the value | `three` and `twelve` checks |
| 9 | Phone tables | Labels and values were mixed; totals appeared on the wrong side | Rows are cards with a title | Layout check |
| 10 | Admin automation, 390 px | Page was 442 px wide | Columns can shrink | Layout check |
| 11 | Tabs on phones | The selected tab could be out of view | The bar scrolls to it | Inspected |
| 12 | Tables at 720 to 1024 px | Edit buttons and differences were cut off | Fewer columns until there is room | Layout check |
| 13 | Private session end | A second request could hide why the session ended | The first reason stays | Private journey |
| 14 | Project page | It said the source was not published | It links to the public repository | Links check |

One private run failed 11 of 23 checks while four other suites used the same computer and emulator. The first request had no reply after five seconds. The cause was not proven. Runs on their own then found defect 13, and passed 23 of 23 three times after the repair. Run the private suites one at a time.

## Demo and private workspace

| Capability | Public demo | Private workspace (emulators only) |
|---|---|---|
| Access | No login, role switcher | Invitation, verified email, second step for attorneys and administrators |
| Data | Fictional, in this browser | Firestore and private files through the API only |
| Permissions | Shown in the browser | Checked on the server for every request |
| Estates, assets, obligations, shares, tasks, filings, scenarios | Yes | Yes |
| Approval | Two sample people | Two separate accounts, exact snapshot |
| Documents | Text and text PDFs, read in the browser | Upload, quarantine, review, versions. Needs a scanner |
| Messages | Simulated outbox | Released to the recipient's portal. No email is sent |
| Beneficiary view | One sample person | Only that person's released statements and messages |
| Audit | Local, can be edited by the device owner | Append-only through the API, includes refused attempts |
| Avery | Local Rules | Local Rules on server records |
| Payments, court filing, external sending | Not available | Not available |
| Estate map, agents, knowledge and memory tools | Yes | Not built |

## Blockers for real client data

1. A new Firebase project on the paid Blaze plan, with a chosen data location. Needs the owner's approval, because it can cost money.
2. A malware scanner. Without one, uploads stay in quarantine.
3. A staging run with real SMS codes, reCAPTCHA, email delivery and action links. The emulator does not test these.
4. Managed backups, point-in-time recovery, alerts and a practised restore.
5. An independent security test and a legal and privacy review.
6. A content security policy for the private site, tested with the sign-in service.

Exact steps are in [SETUP.md](SETUP.md).

## Not verified

- Any private feature on live Google infrastructure
- A real person's time for the walkthrough
- Safari, Firefox, physical phones and screen readers. All browser checks used Google Chrome
- Colour contrast with a measuring tool
- Live model replies. No credential was used
- Load beyond the emulator tests

A passing suite does not prove that no defects remain.
