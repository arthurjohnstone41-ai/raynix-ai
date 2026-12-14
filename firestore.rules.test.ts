/**
 * Security Rules Verification Spec for Raynix AI ("Dirty Dozen" Payloads)
 * Maps to DRAFT_firestore.rules / firestore.rules invariants.
 */
export interface DirtyDozenCase {
  name: string;
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const dirtyDozenPayloads: DirtyDozenCase[] = [
  { name: 'Unauthenticated read on /businesses/b1', path: '/businesses/b1', auth: null, expected: 'PERMISSION_DENIED' },
  { name: 'Cross-tenant read on customer PII', path: '/businesses/b_other/customers/c1', auth: { uid: 'user_a' }, expected: 'PERMISSION_DENIED' },
  { name: 'Cross-tenant list on appointments', path: '/businesses/b_other/appointments', auth: { uid: 'user_a' }, expected: 'PERMISSION_DENIED' },
  { name: 'Shadow field injection on /users/{uid}', path: '/users/user_a', auth: { uid: 'user_a' }, payload: { uid: 'user_a', isAdmin: true }, expected: 'PERMISSION_DENIED' },
  { name: 'Owner spoofing on /businesses/{id}', path: '/businesses/b_spoof', auth: { uid: 'user_a' }, payload: { ownerId: 'victim_uid' }, expected: 'PERMISSION_DENIED' },
  { name: 'OwnerId mutation on update', path: '/businesses/b1', auth: { uid: 'user_a' }, payload: { ownerId: 'attacker_uid' }, expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin modifying subscriptionPlans', path: '/subscriptionPlans/starter', auth: { uid: 'user_a' }, payload: { priceMonthly: 0 }, expected: 'PERMISSION_DENIED' },
  { name: 'ID Poisoning on businessId', path: '/businesses/../../etc', auth: { uid: 'user_a' }, expected: 'PERMISSION_DENIED' },
  { name: 'Resource exhaustion > 4000 chars', path: '/businesses/b1/knowledge/k1', auth: { uid: 'user_a' }, payload: { content: 'x'.repeat(5000) }, expected: 'PERMISSION_DENIED' },
  { name: 'Terminal appointment status mutation', path: '/businesses/b1/appointments/a1', auth: { uid: 'user_a' }, payload: { status: 'confirmed' }, expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email spoofing admin', path: '/subscriptionPlans/starter', auth: { uid: 'spoof', email: 'arthurjohnstone41@gmail.com', email_verified: false }, expected: 'PERMISSION_DENIED' },
  { name: 'Blanket list query without ownerId', path: '/businesses', auth: { uid: 'user_a' }, expected: 'PERMISSION_DENIED' },
];
