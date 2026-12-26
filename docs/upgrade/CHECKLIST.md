# Upgrade checklist

Branch `upgrade/private-workspace`. The submitted build (`main`, commit `8558651`) and the live site are not changed by this work.
`MASTER_PROMPT.md` is the original prompt. The instruction for this upgrade is a separate follow-up and is not part of it.

Status: `todo`, `doing`, `done` (with the evidence that proves it) or `blocked` (with the exact external need).

| # | Goal | Acceptance test | Status | Latest result |
|---|---|---|---|---|
| 1 | Baseline is green before edits | Type check, 38 unit tests, build, 12 claims, 26 routes, 10 checks | done | All passed on 2026-12-26 at 16:56 |
| 2 | Approval correctness | Failing regression tests first, then green | done | 20 of 29 new tests failed before the fix; all pass after it (`tests/approval.test.ts`) |
| 3 | Two-person approval with separate identities | Same person cannot request and approve, also after a role change | done | Demo and private service done. Two accounts are compared, not roles |
| 4 | Private identity and invitations | Emulator tests: verify, MFA, invite expiry and reuse, revoke | done | Private journey and service tests on emulators. Live SMS and email not verified |
| 5 | Protected estate workflow | Emulator tests across two organizations and two estates | done | Service tests 45 on Firestore, journey 23 of 23 |
| 6 | Permission matrix | Table-driven allow and deny tests at the server | done | Written matrix applied to every command and route in `functions/test/private.test.ts` |
| 7 | Documents, messages, audit, reminders, assistant are protected | Emulator tests | done | Service tests, plus `npm run test:recovery` for direct access. No scanner, so files stay in quarantine outside the emulator |
| 8 | Demo and private data stay separate | No demo key or record in private code paths; no private call from public pages | done | `isolated` check and a browser storage check |
| 9 | At most six primary destinations, one primary action per screen | Browser check and screenshot review | done | `nav` check and screenshots |
| 10 | Mobile estate name readable, tables usable | 360, 390, 768, 1024, 1440 px and 200% zoom | done | 474 screens, 0 layout findings |
| 11 | Judge walkthrough under two minutes | Timed run, method stated | done | 103 s estimated: machine time plus a reading allowance. No person was timed |
| 12 | Three random claims in one session, no reset | Browser run | done | `three` and `twelve` checks |
| 13 | Visual review of every distinct screen | Screenshots opened and inspected, defects logged | done | 79 demo screens and 30 private screens at two widths. 14 defects logged and repaired |
| 14 | Final suite on the final build | Everything rerun after the last repair | done | Build `a5996f3aa7f1`, all suites rerun |
| 15 | QA report, setup steps, go or no-go | `docs/upgrade/QA_REPORT.md` | done | Demo GO after owner approval. Real client data NO-GO |

Decisions that stay fixed: calculations are deterministic, people decide, private features fail closed, nothing is deployed without permission.

Outstanding, all outside this branch: release approval, a paid Firebase project, a malware scanner, live SMS and email checks, managed backups, an independent security test. See `QA_REPORT.md`.
