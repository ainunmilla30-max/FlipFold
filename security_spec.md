# Security Specification — FlipFold Laundry

## Data Invariants
1. Only authenticated, email-verified users with a registered profile in `/users/{uid}` (or the bootstrapped admin email `ainunmilla30@gmail.com`) can read or mutate operational collections.
2. Self-registered users cannot self-assign `role: "administrator"` or `"manager"` unless they are the verified bootstrapped admin.
3. Users cannot modify their own `role`, `uid`, or `createdAt` fields after account creation.
4. Every Laundry Order and Side-Business Order must match `cashierUid == request.auth.uid` on creation (unless created by an admin).
5. All string fields enforce bounded `.size()` limits and document IDs match `^[a-zA-Z0-9_\-]+$`.
6. Operational `orders`, `sideOrders`, `attendance`, and `activityLogs` enforce `outletId` and RBAC checks; `activityLogs` are append-only (no client update/delete).
7. Once a laundry order reaches `status: "picked_up"`, only an Administrator or Manager can amend it.
8. PII in `/users/{userId}` is readable only by the owner, an Administrator, or a Manager.
9. `settings`, `outlets`, `catalog`, and `sideProducts` mutations are restricted to Administrators (and Managers for `sideProducts` stock updates).
10. Timestamps (`createdAt`, `updatedAt`) are validated against `request.time`.

## Red Team Scenarios Tested
1. Unverified email user attempting to create an order -> DENIED.
2. Non-admin registering with `role: "administrator"` -> DENIED.
3. Staff user escalating own `role` via `updateDoc` -> DENIED.
4. Cashier injecting a shadow field (`isApproved: true`) into `/orders` -> DENIED.
5. Cashier forging `cashierUid` to another employee's UID -> DENIED.
6. Staff user modifying a `picked_up` terminal order -> DENIED.
7. Oversized ID (`>128` chars) or invalid ID characters -> DENIED.
8. Staff deleting an `activityLogs` record -> DENIED.
9. Staff changing global pricing in `/catalog` -> DENIED.
10. Non-owner reading another employee's PII in `/users` -> DENIED.
11. Spoofed admin email with `email_verified: false` -> DENIED.
12. Negative totalAmount or invalid status enum value -> DENIED.
