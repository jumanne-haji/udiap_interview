/**
 * Security rules verification specification for UDIAP Firestore rules.
 * Covers the 12 adversarial "Dirty Dozen" payloads from security_spec.md.
 */

export const dirtyDozenPayloads = [
  {
    name: '1. Cross-user profile read',
    operation: 'GET /users/victimUid as attackerUid',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified email write',
    operation: 'CREATE /users/uid with email_verified: false',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Shadow field injection',
    operation: 'CREATE /users/uid/careers/c1 with extra isAdmin: true',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Identity spoofing',
    operation: 'CREATE /users/attackerUid/careers/c1 with userId: victimUid',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Path ID poisoning',
    operation: 'CREATE /users/uid/careers/' + 'a'.repeat(1500),
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Client-forged timestamp',
    operation: 'CREATE /users/uid/careers/c1 with client timestamp != request.time',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Immutable createdAt overwrite',
    operation: 'UPDATE /users/uid/careers/c1 modifying createdAt',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Orphaned interview creation',
    operation: 'CREATE /users/uid/interviews/i1 referencing nonexistent careerId',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Terminal state bypass',
    operation: 'UPDATE /users/uid/interviews/i1 when existing status == completed',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Unbounded reportMarkdown payload',
    operation: 'CREATE /users/uid/researchDossiers/d1 exceeding 50000 chars',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Unbounded keySignals array',
    operation: 'CREATE /users/uid/researchDossiers/d1 with > 12 items',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Cross-user list scraping',
    operation: 'LIST /users/victimUid/interviews as attackerUid',
    expected: 'PERMISSION_DENIED',
  },
];
