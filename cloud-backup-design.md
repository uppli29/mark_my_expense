# Cloud Backup Feature Design

**Status:** Revised proposal for review  
**Project:** Mark My Expense  
**Last updated:** 2026-11-28

**Current audience:** Personal use only. This assumption keeps public-store compliance work out of the initial scope. Revisit the rollout and privacy requirements before distributing publicly.

## Purpose

Let a user explicitly back up their locally stored expense data to the cloud so it can be recovered later or on another device. The feature uses Firebase Authentication for account identity and Cloud Firestore for backup storage.

This is a **manual backup feature**, not continuous synchronization. SQLite remains the app's local source of truth, and no data is uploaded unless the user starts and confirms a backup.

## Goals

- Keep the app fully usable offline without signing in.
- Require sign-in before cloud backup is available.
- Upload data only after a direct user action and confirmation.
- Store each user's backup separately and enforce ownership in Firestore security rules.
- Preserve the existing local database if sign-in or upload fails.
- Make the backup contents, last successful backup time, and outcome clear to the user.

## Out of scope for the first version

- Automatic or background backups.
- Continuous two-way synchronization.
- User-facing restore and merge UI.
- Social sign-in providers unless selected as a product requirement.
- Uploading processed SMS hashes, notification settings, or other operational metadata.

The restore UI can follow later, but a compatible importer and round-trip validation are release gates. A backup that has never been restored is not yet a verified recovery feature.

## Proposed user experience

Add a **Cloud Backup** section to Settings.

### Signed-out state

- Explain that sign-in enables manual backups and does not start automatic uploads.
- Offer **Create account** and **Sign in** using email and password.
- Provide appropriate validation and Firebase error messages without exposing internal details.
- Include password reset and email verification flows if email/password is used.
- Keep all local expense features available while signed out.

### Signed-in state

- Show the signed-in email.
- Show **Back up now**.
- Show the time of the last successful backup, if any.
- Provide **Sign out**.

### Backup flow

1. User taps **Back up now**.
2. Show a confirmation that lists the data included: accounts, expenses, budgets, and budget category limits. State that the data will be uploaded to the user's cloud account.
3. On confirmation, read and serialize a consistent local snapshot.
4. Upload the snapshot in bounded chunk documents to the signed-in user's Firestore location.
5. Show progress while the operation runs and prevent duplicate concurrent backup actions.
6. On success, show confirmation and update the last successful backup time.
7. On failure, show a useful error and leave the previous cloud backup and local database unchanged.

The app must not upload on sign-in, app launch, database edits, or any screen focus event.

## Data included

The snapshot should contain:

- All accounts: local ID, name, type, icon key, and creation timestamp.
- All expenses: local ID, account ID, amount, category ID, description, date, and creation timestamp.
- All budgets: local ID, title, type, reference month, and creation timestamp.
- All budget category limits: local ID, budget ID, category ID, and limit.
- Processed SMS hashes, so restoring on a new device does not cause the next inbox scan to re-import transactions already represented by expenses.
- Backup metadata: schema version, backup timestamp, app version if available, counts per entity type, chunk count, checksum, and encryption format identifier.

Notification schedules and theme preferences are excluded unless later required.

IDs and relationships must be preserved within the snapshot so that expense-to-account and category-limit-to-budget references remain valid when a future restore is designed.

## Cloud data layout

Use a per-user path so Firebase rules can enforce ownership:

```text
users/{uid}/backups/{backupId}
```

For small snapshots, `backups/{backupId}` may contain metadata and one or more payload documents. Avoid placing an unbounded list of all expenses in one Firestore document: Firestore documents have size limits. A scalable layout is:

```text
users/{uid}/backups/{backupId}             # status, schema, counts, chunkCount, checksum
users/{uid}/backups/{backupId}/chunks/{n}  # table name plus a bounded array of rows
users/{uid}/meta/latest                    # latest complete backup ID and timestamp
```

Use deterministic chunk IDs under each backup ID so an interrupted upload can safely retry. A chunk should contain a single table's rows and stay comfortably below Firestore's 1 MiB document limit; use a conservative target such as 300 rows and measure serialized size, splitting earlier when needed. Chunks reduce document read/write/delete costs compared with one document per row. The backup metadata and latest pointer remain separate from payload chunks.

Keep the two most recent complete snapshots. Upload a new snapshot under a fresh ID, mark it complete only after all chunks are acknowledged, update `meta/latest`, and only then delete snapshots older than the newest two. At the start of a new backup, detect stale `uploading` snapshots and clean them up safely. Deletion must explicitly remove chunk documents because Firestore does not cascade deletes into subcollections.

## Authentication and Firebase setup

- Use Firebase Authentication with email/password for the first version, unless another provider is explicitly chosen.
- Include email verification and password reset if email/password is selected; these are needed to make accounts recoverable.
- Persist the Firebase auth session across app restarts using the supported React Native persistence setup.
- Do not store user passwords in the app database or AsyncStorage.
- Register the Expo app with Firebase and load Firebase project configuration through app configuration/environment variables appropriate to development and production builds.
- Create Cloud Firestore in a selected region and use restrictive rules from the start.
- Review Firebase pricing, quotas, document limits, and expected backup sizes before release.
- Choose and document the Firebase SDK integration (Firebase JavaScript SDK with React Native persistence, or React Native Firebase). This affects Expo configuration, native builds, and App Check support; validate the choice against the project's development-client workflow before coding.

## Security rules

Rules must deny access by default and allow only a signed-in user to read or write under their own UID path. Conceptually:

```text
match /users/{userId}/{document=**} {
  allow read, write: if request.auth != null
                     && request.auth.uid == userId;
}
```

This is an illustrative ownership condition, not a complete production ruleset. Rules should cover both backup chunks and the `meta/latest` pointer, validate document shape and size, and constrain allowed fields and chunk counts where practical. Validate rules against the exact paths before deployment. Never use open test rules for real expense data.

For personal use, App Check can be deferred while the app is limited to the owner's builds and Firebase rules still enforce ownership. If distributing beyond personal use, evaluate App Check as an additional abuse defense. It complements authentication and security rules; it does not replace them. Validate native attestation compatibility with the selected SDK and Expo build setup, monitor metrics, then enforce it.

Firebase client configuration values identify the Firebase project; they are not authorization secrets. Authorization depends on Firebase Authentication and Firestore Security Rules.

## Proposed code organization

- `src/services/firebase.ts`: initialize Firebase app, Auth, and Firestore.
- `src/services/authService.ts`: create account, sign in, sign out, and observe auth state.
- `src/services/cloudBackupService.ts`: read local tables, build a typed snapshot, upload records, and update backup metadata.
- `src/types/backup.ts`: snapshot and metadata types, including schema version.
- `src/screens/SettingsScreen.tsx`: render signed-out/signed-in states, confirmation, progress, and outcome.
- Firebase security rules file/configuration: tracked with the repository if Firebase CLI is adopted.

Keep Firebase calls out of screens and preserve current local repository behavior. The backup service can use `getDatabase()` from `src/database/database.ts` to read the local SQLite tables.

## Upload behavior and consistency

- Read all included tables and validate their relationships inside one SQLite read transaction (e.g. Expo SQLite's transaction API) so concurrent edits do not produce mismatched records.
- Include a schema version so future backup formats can evolve and restore code can interpret older snapshots.
- Validate relationship integrity before upload (e.g. every expense account ID and budget category budget ID exists in the snapshot).
- Chunk each table by both row count and serialized byte size. Do not assume a fixed row count always fits a Firestore document or a single write batch.
- Write a backup manifest in an `uploading` state, upload deterministic chunks, wait for server acknowledgement, mark the manifest `complete`, and update the user's latest pointer only after all writes succeed.
- Use an explicit online/connectivity check and a bounded timeout for the manual backup flow. Do not leave an indefinite spinner if SDK writes are queued while offline. A write acknowledged later must not cause stale UI to report success for a cancelled or abandoned operation.
- If upload fails partway, do not mark the snapshot complete or advance the latest pointer. Clean up the incomplete snapshot best-effort and detect stale uploads at the next backup.
- Make retries idempotent by writing chunks to deterministic paths under the same backup ID.
- Calculate and store a checksum for the serialized snapshot/chunk set; verify it before declaring the upload complete and when importing.

## Errors and edge cases

- No network: keep local data intact, detect the offline condition, and explain that the backup could not be confirmed. Bound the operation with a timeout and avoid treating a locally queued write as a completed cloud backup.
- Expired or missing auth: prompt the user to sign in again; do not upload anonymously.
- Permission denied: treat as a rules/configuration error and report a generic failure to the user while logging safe diagnostic details for development.
- Large dataset or partial upload: handle chunking and retries; never claim success until all records and metadata are complete.
- User signs out during upload: cancel if possible or avoid updating the latest pointer after auth changes; report the final state accurately.
- Repeated taps: disable the action while an upload is active.
- Empty database: allow with a warning. If the newest complete backup is non-empty, require a second explicit confirmation before an empty local snapshot can become the latest backup.
- Account deletion: provide a clear deletion path where required by distribution policy; delete all cloud backup metadata and chunks before deleting the Firebase Auth user. Do not imply that signing out deletes backups.

## Privacy and user expectations

- Explain that backups contain personal financial records and are stored in the user's Firebase account.
- Clearly indicate that cloud backup is optional and manual.
- Signing out should not erase local data or cloud backups.
- For personal use, document what data is uploaded and retain a way to delete the Firebase account and its backup data. Before public distribution, update the privacy policy and store disclosures to cover the account identifier and uploaded financial data. Google Play requires an in-app account deletion path and an external web resource to initiate deletion; associated data must be deleted.
- Firebase encrypts data in transit and at rest as part of its managed service, but that is not end-to-end encryption. If only the user should be able to read backups, client-side encryption and a recovery-key design would be a separate requirement.

## Rollout plan

1. Create Firebase project, enable Email/Password Auth, create Firestore, choose region, and establish secure rules.
2. Choose the Firebase SDK approach, Expo/native build setup, Auth persistence, and App Check strategy.
3. Implement sign-up, sign-in, verification, password reset, sign-out, and auth state in Settings.
4. Define and validate the versioned snapshot and chunk format, including processed SMS hashes and checksum.
5. Implement manual upload with user scoping, progress, timeout/offline behavior, retry-safe paths, latest pointer, two-snapshot retention, and stale-upload cleanup.
6. Implement the importer and restore path internally, even if restore UI is deferred. Make round-trip verification (backup → clear test DB → import → compare all rows/relationships/hashes) a release gate.
7. Review backup consent text, empty backup behavior, personal account deletion, and cost/size limits.
8. Validate security rules and backup/restore behavior with test Firebase users and representative small/large datasets before relying on it.
9. Before any public release, revisit App Check enforcement, privacy policy and store disclosures, and in-app plus external account deletion requirements.

## Decisions to confirm before implementation

1. **Distribution:** personal use is the current target. Reassess App Check, privacy/store disclosures, and account-deletion requirements if the app is shared or published.
2. **Sign-in provider:** email/password with verification/reset is the proposal; confirm if Google or Apple is required at launch.
3. **SDK integration:** Firebase JavaScript SDK or React Native Firebase? Confirm after checking Expo/native module requirements and supported App Check providers.
4. **Retention:** the proposal is to retain the latest two complete snapshots and delete older ones after a new backup succeeds.
5. **Restore UI:** defer the UI, but build and round-trip-test the importer before release.
6. **Encryption:** Firebase-managed encryption for v1, with an `encryption` manifest field; client-side encryption requires a separate recovery-key design.
7. **Empty backup:** allow with warning; require additional confirmation if replacing a non-empty latest backup.
8. **Account deletion:** support deleting the account and its cloud backups, especially for public distribution.

## Existing project context

The app is an Expo/React Native TypeScript application. Local SQLite tables and initialization are in `src/database/`; repositories exist for accounts, expenses, and budgets. Settings UI is in `src/screens/SettingsScreen.tsx`. The app is currently offline-first and has no Firebase dependency or cloud sync. Android SMS inbox scanning and the Android home-screen widget are separate features and should not trigger cloud uploads.

## Verified platform considerations

- Firestore's free quota currently lists 20,000 document writes and 20,000 deletes per day, 50,000 reads per day, and a 1 GiB stored-data quota; quotas reset daily. Actual availability and pricing should be rechecked before launch. Chunking is important because writes, reads, and deletes are metered per document. [Firestore pricing](https://firebase.google.com/docs/firestore/pricing)
- A Firestore document has a 1 MiB size limit, so chunk payloads must be bounded by serialized size as well as row count. [Firestore quotas](https://firebase.google.com/docs/firestore/quotas)
- Firestore supports offline persistence and synchronization on supported client platforms. The design therefore requires explicit online/timeout handling and must not assume that initiating a write means the server has acknowledged it. Validate exact write-promise behavior with the selected SDK and Expo runtime. [Firestore offline access](https://firebase.google.com/docs/firestore/manage-data/enable-offline)
- Firebase App Check helps reduce unauthorized-client abuse, while Auth and Security Rules enforce user identity and data ownership. App Check is not a substitute for either. [Firebase App Check](https://firebase.google.com/docs/app-check)
- Google Play requires an in-app account deletion route and an external deletion web resource for apps that allow account creation, plus deletion of associated user data. Confirm current policy before a Play release. [Google Play user data policy](https://support.google.com/googleplay/android-developer/answer/10144311)
