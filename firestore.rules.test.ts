/**
 * Verification spec for the Dirty Dozen security payloads defined in security_spec.md.
 * Documents the expected PERMISSION_DENIED outcomes for adversarial operations.
 */
export const dirtyDozenCases = [
  { id: 1, name: 'Unauthenticated Create', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified Email Write', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Identity Spoofing', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow Field Injection', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Client Timestamp Forgery', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'ID Poisoning', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Resource Exhaustion (1MB String)', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Blanket List Scraping', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Cross-User Read', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Immutable Field Tampering', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Terminal State Bypass', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Orphaned Service Photo', expected: 'PERMISSION_DENIED' },
] as const;
