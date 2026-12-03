/**
 * Phase 0 TDD Specification for Uzhavan World Firestore Security Rules
 * Verifies all 12 Dirty Dozen payloads are rejected by the ruleset.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: 'farmers' | 'farmer_alerts';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  { id: 1, name: 'Unauthenticated Profile Read', collection: 'farmers', operation: 'get', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Cross-Farmer PII Read', collection: 'farmers', operation: 'get', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified Email Write', collection: 'farmers', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'UID Spoofing on Profile Create', collection: 'farmers', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Shadow Field Injection', collection: 'farmers', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'String Overflow on BioNote', collection: 'farmers', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Forged Client Timestamp on Create', collection: 'farmers', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Immutable Field Mutation on Update', collection: 'farmers', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Invalid Channel Enum on Alert', collection: 'farmer_alerts', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Cross-User Alert List Scraping', collection: 'farmer_alerts', operation: 'list', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Immutable Alert Log Update Attempt', collection: 'farmer_alerts', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Path ID Poisoning', collection: 'farmer_alerts', operation: 'create', expected: 'PERMISSION_DENIED' },
];
