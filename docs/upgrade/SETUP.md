# Private workspace: setup and operation

The private workspace is **not deployed**. Everything below was built and tested in local Firebase emulators with fictional people. Steps marked **not verified** have never been run against a live project. Do not enter client data until every blocker in [QA_REPORT.md](QA_REPORT.md) is closed.

## 1. What fails closed

| Condition | Result |
|---|---|
| The site is built without `VITE_FIREBASE_*` values | Private pages say "Private workspace is not available here" and make no call |
| `EVERTRUST_PRIVATE_ENABLED` is not `true` | Every API call answers 503, and reminders do not run |
| `EVERTRUST_ORIGINS` does not list the site | Every write is refused |
| No malware scanner is connected | Uploaded files stay in quarantine and cannot be opened or used as evidence |
| No external model is connected | Avery answers with Local Rules only |
| Firestore and Storage rules | Browsers have no direct access. Only the API reads and writes |

## 2. Try it locally

You need Node.js 20, Java 17 and the Firebase CLI. The project name `demo-evertrust` cannot reach a live project.

```bash
npm install && (cd functions && npm install)
npm run emulators
```

Then, in a second terminal:

```bash
npm run e2e:private
npm run test:emulator
npm run test:recovery
```

The site is at http://localhost:5055. Emulator email links and text codes appear in the emulator, not in a mailbox or phone.

## 3. Production setup (not verified)

Use a **new** Firebase project. Do not reuse the public demo project.

1. Create the project and move it to the Blaze plan. Functions need it, and it can cost money. Set a budget alert first.
2. Choose the Firestore and Storage location before you create them. It cannot be changed later. The API runs in `us-central1` (`functions/src/index.ts`). Change it there and in `firebase.json` if records must stay in another region.
3. Authentication: turn on Email/Password. Turn on Identity Platform, then SMS multi-factor authentication. Allow only the regions you need. Set a password policy of at least 12 characters, and turn on email enumeration protection.
4. Authentication templates: set the action URL to `https://<your-host>/account`. Verification and password reset links open there. Add your host to the authorized domains and remove the ones you do not use.
5. Web build: set `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID` and `VITE_FIREBASE_APP_ID`, then run `npm run build`. These values identify the project and are not secrets. Never set `VITE_FIREBASE_EMULATOR`.
6. Functions: copy `functions/.env.example` to `functions/.env.<project-id>`. Set `EVERTRUST_ORIGINS` to the exact site address. Leave `EVERTRUST_PRIVATE_ENABLED` empty for now.
7. Deploy rules and indexes first, then the API, then the site:

```bash
npm run build:api
firebase deploy --only firestore,storage --project <project-id>
firebase deploy --only functions,hosting --project <project-id>
```

8. Give the function's service account only the roles it needs: Firestore user, Storage object admin on the private bucket, Firebase Authentication admin and Logs writer.
9. Connect a malware scanner by implementing `Scanner` in `functions/src/ports.ts`. A result other than `clean` keeps the file in quarantine.
10. Repeat the private journey and the denied-access checks on a staging project with fictional people. Test SMS and reCAPTCHA with a real phone. The emulator does not check either one.
11. Set `EVERTRUST_PRIVATE_ENABLED=true` and deploy the functions again.

### First administrator

No page lets anyone become an administrator. A trusted operator does this once per organization:

1. The person opens `/register`, creates their own account and verifies their email.
2. The operator signs in to Google Cloud on their own machine and previews the change. Nothing is written without `--confirm`:

```bash
node scripts/provision-owner.mjs --project <project-id> --email <address> --org <short-id> --name "<Organization>" --zone America/Chicago
```

3. The operator confirms the person through a second channel, then repeats the command with `--confirm`.
4. The administrator adds a second sign-in step, then invites staff. Attorneys invite beneficiaries.

An invitation works once, for one email address, for 72 hours. EverTrust does not send it. The administrator copies the link and passes it on.

## 4. Data and migration

- A new organization starts empty. There is no earlier private data, so there is nothing to migrate.
- Demo records live in browser storage and are never imported. The private code has no import path for them.
- Records carry a version number (`v`). A write with an old version is refused.
- To undo the upgrade before launch, deploy the earlier site and set `EVERTRUST_PRIVATE_ENABLED` empty. The demo does not depend on the API.

## 5. Avery and processing

- Avery uses only the records of the open estate, read on the server after a fresh access check.
- No external model is connected to private records (`model: null` in `functions/src/index.ts`). Connecting one needs a signed processing agreement, an approved retention setting, a consent screen, a server-side key in Secret Manager and new tests. An organization cannot turn it on alone.
- Documents are stored in the Storage bucket of the project, in the location chosen in step 3.2. The processor is Google Cloud. Closed estates are kept for the number of days in organization settings, and a hold blocks deletion.
- An administrator deletes a closed estate after the retention period by typing its case number. This removes its records and files. Backups keep a copy until they expire.

## 6. Backup and restore

`npm run test:recovery` copies every record and file from the emulator into an empty, disposable place, compares SHA-256 values and removes the copy. This proves the data model can be restored. It does not test the managed service.

In production (not verified):

1. Turn on Firestore point-in-time recovery and a daily backup schedule with 30-day retention. Turn on object versioning for the bucket.
2. Every quarter, restore the latest backup into a **new** database, compare record counts, open one estate with a test account, and delete the copy.
3. After an incident, restore into a new database first. Compare it before you point the API at it. Never restore over live records.

## 7. Monitoring

Logs hold a correlation ID, method, route pattern, status, duration and user ID. They never hold names, document text, tokens or passwords. Create alerts for:

- API errors (status 500 and above) over 1% for five minutes
- More than 20 refused calls (403, 404 or 429) from one user in ten minutes
- A failed `reminders` run, or none in two hours. Failed jobs also show under Activity, Reminder jobs
- Any change to rules, service accounts or the function environment
- Budget use over 50% and 90%

## 8. Incident response

1. **Contain.** Set `EVERTRUST_PRIVATE_ENABLED` empty and deploy the functions. Every API call then answers 503. The public demo keeps working.
2. **Revoke.** Suspend the member. For an account takeover, also revoke the user's refresh tokens. Sessions are checked for revocation on every call.
3. **Preserve.** Export the logs and the organization activity before you change anything else.
4. **Assess.** Use correlation IDs and activity to list the records that were read or changed.
5. **Notify.** Counsel decides who must be told and when. EverTrust does not decide legal duties.
6. **Recover.** Fix the cause, add a failing test for it, restore if needed, and turn the service on again.

## 9. Rollback

- Site: roll back to the previous release in Firebase Hosting.
- API: deploy the previous commit. Its records stay readable while the record format is unchanged.
- Rules: they deny everything to browsers. There is no reason to loosen them during a rollback.

## 10. Public demo release

Publish only the demo with `firebase.demo.json`. It has no API route:

```bash
npm run build
firebase deploy --config firebase.demo.json --only hosting --project evertrust-probate
```

Build it without `VITE_FIREBASE_*` values, so the private pages stay closed. This changes the live competition site, so it needs the owner's permission.
