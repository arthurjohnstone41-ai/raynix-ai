# Raynix AI Firestore Security Specification

## 1. Data Invariants
1. A business workspace (`/businesses/{businessId}`) always has an immutable `ownerId` matching the authenticated Firebase UID at creation.
2. Every business subcollection (`knowledge`, `customers`, `appointments`, `conversations`, `messages`, `staff`, `notifications`) strictly derives access from the parent `/businesses/{businessId}` document's `ownerId` (or Super Admin), enforcing strict business-level isolation.
3. Users cannot self-assign admin privileges (`role` in `/users/{userId}` can only be `'owner'` or `'employee'`; Super Admin is verified via `/admins/{uid}` or verified runtime admin email `arthurjohnstone41@gmail.com` with `email_verified == true`).
4. Terminally locked states: Once an appointment reaches `status == 'cancelled'` or `status == 'completed'`, non-admin users cannot re-open it. Once a support ticket reaches `status == 'resolved'`, non-admin users cannot modify it.
5. All timestamps (`createdAt`, `updatedAt`) are enforced against `request.time`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read on `/businesses/b1`**: `request.auth == null` -> Denied.
2. **Cross-tenant read on `/businesses/b_other/customers/c1`**: Authenticated user B reading user A's customer PII -> Denied.
3. **Cross-tenant list on `/businesses/b_other/appointments`**: Querying another business's appointments -> Denied.
4. **Shadow field injection on `/users/{uid}`**: Creating user with `isAdmin: true` or `role: 'admin'` -> Denied (`hasOnly`).
5. **Owner spoofing on `/businesses/{id}`**: Creating business with `ownerId: 'victim_uid'` -> Denied (`incoming().ownerId == request.auth.uid`).
6. **Privilege escalation on `/businesses/{id}`**: Updating `ownerId` to another UID -> Denied (`incoming().ownerId == existing().ownerId`).
7. **Non-admin modifying `/subscriptionPlans/starter`**: Regular business owner changing plan price -> Denied (`isAdmin()`).
8. **ID Poisoning on `/businesses/../../etc`**: Document ID failing `^[a-zA-Z0-9_\-]+$` or `> 128` chars -> Denied (`isValidId()`).
9. **Resource Exhaustion (1MB string)**: Writing a `name` > 120 chars or `content` > 4000 chars -> Denied.
10. **Terminal state mutation**: Updating a `completed` appointment back to `confirmed` as business owner -> Denied.
11. **Unverified email spoofing**: Spoofing admin email when `request.auth.token.email_verified == false` -> Denied.
12. **Blanket list query on `/users` or `/businesses`**: Listing `/businesses` without `ownerId == request.auth.uid` filter as non-admin -> Denied.
