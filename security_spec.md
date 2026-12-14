# Security Specification — UDIAP Career & Research Platform

## 1. Data Invariants
1. User records (`/users/{userId}`) contain PII (`email`) and are strictly readable and writable only by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`). Collection listing on `/users` is permanently denied (`allow list: if false`) to prevent PII enumeration.
2. Career profiles (`/users/{userId}/careers/{careerId}`) can only be created, read, updated, or deleted by the parent user (`userId == request.auth.uid`), with parent `/users/{userId}` existence verified on creation.
3. Research dossiers (`/users/{userId}/researchDossiers/{dossierId}`) belong strictly to `userId`, require parent user document existence, and if linked to a `careerId`, require that career document to exist.
4. Career interviews (`/users/{userId}/interviews/{interviewId}`) must reference an existing career in `/users/{userId}/careers/{careerId}` on creation and obey terminal state locking: once `status == 'completed'`, no further updates are permitted.
5. `createdAt`, `uid`/`id`, and `userId` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Cross-user profile read (`GET /users/victimUid` as `attackerUid`) -> PERMISSION_DENIED.
2. Unverified email write (`CREATE /users/uid` with `email_verified: false`) -> PERMISSION_DENIED.
3. Shadow field injection (`CREATE /users/uid/careers/c1` with extra `isAdmin: true`) -> PERMISSION_DENIED.
4. Identity spoofing (`CREATE /users/attackerUid/careers/c1` with `userId: "victimUid"`) -> PERMISSION_DENIED.
5. Path ID poisoning (`CREATE /users/uid/careers/../../evil` or 1.5KB ID string) -> PERMISSION_DENIED.
6. Client-forged timestamp (`CREATE /users/uid/careers/c1` with `createdAt` != `request.time`) -> PERMISSION_DENIED.
7. Immutable `createdAt` overwrite (`UPDATE /users/uid/careers/c1` changing `createdAt`) -> PERMISSION_DENIED.
8. Orphaned interview creation (`CREATE /users/uid/interviews/i1` with nonexistent `careerId`) -> PERMISSION_DENIED.
9. Terminal state bypass (`UPDATE /users/uid/interviews/i1` when existing `status == 'completed'`) -> PERMISSION_DENIED.
10. Unbounded string / DoW payload (`CREATE /users/uid/researchDossiers/d1` with 200KB `reportMarkdown`) -> PERMISSION_DENIED.
11. Unbounded array poisoning (`CREATE /users/uid/researchDossiers/d1` with 50 `keySignals` or invalid element type) -> PERMISSION_DENIED.
12. Cross-user list scraping (`LIST /users/victimUid/interviews` as `attackerUid`) -> PERMISSION_DENIED.
