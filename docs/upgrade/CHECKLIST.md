# Upgrade checklist

Branch `upgrade/private-workspace`. The submitted build (`main`, commit `8558651`) and the live site are not changed by this work.
`MASTER_PROMPT.md` is the original prompt. The instruction for this upgrade is a separate follow-up and is not part of it.

Status: `todo`, `doing`, `done` (with the evidence that proves it) or `blocked` (with the exact external need).

| # | Goal | Acceptance test | Status | Latest result |
|---|---|---|---|---|
| 1 | Baseline is green before edits | Type check, 38 unit tests, build, 12 claims, 26 routes, 10 checks | done | All passed on 2026-12-26 at 16:56 |
| 2 | Approval correctness | Failing regression tests first, then green | done | 20 of 29 new tests failed before the fix; all pass after it (`tests/approval.test.ts`) |
| 3 | Two-person approval with separate identities | Same person cannot request and approve, also after a role change | doing | Demo done. Private service pending |
| 4 | Private identity and invitations | Emulator tests: verify, MFA, invite expiry and reuse, revoke | todo | |
| 5 | Protected estate workflow | Emulator tests across two organizations and two estates | todo | |
| 6 | Permission matrix | Table-driven allow and deny tests at the server | todo | |
| 7 | Documents, messages, audit, reminders, assistant are protected | Emulator tests | todo | |
| 8 | Demo and private data stay separate | No demo key or record in private code paths; no private call from public pages | todo | |
| 9 | At most six primary destinations, one primary action per screen | Browser check and screenshot review | todo | |
| 10 | Mobile estate name readable, tables usable | 360, 390, 768, 1024, 1440 px and 200% zoom | todo | |
| 11 | Judge walkthrough under two minutes | Timed run, method stated | todo | |
| 12 | Three random claims in one session, no reset | Browser run | todo | |
| 13 | Visual review of every distinct screen | Screenshots opened and inspected, defects logged | todo | |
| 14 | Final suite on the final build | Everything rerun after the last repair | todo | |
| 15 | QA report, setup steps, go or no-go | `docs/upgrade/QA_REPORT.md` | todo | |

Decisions that stay fixed: calculations are deterministic, people decide, private features fail closed, nothing is deployed without permission.
