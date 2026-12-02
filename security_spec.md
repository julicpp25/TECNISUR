# Security Specification — Phase 0: Payload-First Security TDD

## 1. Data Invariants

1. **Default-Deny Catch-All**: No unlisted collection or subcollection may ever be read or written (`match /{document=**} { allow read, write: if false; }`).
2. **Verified Authentication Gate**: All writes require `request.auth != null` and `request.auth.token.email_verified == true`.
3. **Zero Self-Privilege Escalation (`UserProfile`)**: A non-admin user creating `/users/{userId}` can ONLY create their own profile (`userId == request.auth.uid` and `incoming().uid == request.auth.uid`) and MUST set `role == 'tecnico'`. Only the bootstrapped owner (`juliocporrasp1985@gmail.com` with `email_verified == true`) or an existing `/admins/{uid}` document can create or assign `role == 'admin'`.
4. **PII Isolation (`UserProfile`)**: `/users/{userId}` contains `email` and `name`. Blanket `isSignedIn()` reads are forbidden; `get` is restricted strictly to `isOwner(userId) || isAdmin()`, and `list` is restricted strictly to `isAdmin()`.
5. **Strict Ownership & Role Scoping (`ServiceOrder`)**:
   - Creation requires `incoming().createdByUid == request.auth.uid`, valid schema bounds, and `createdAt == request.time && updatedAt == request.time`.
   - List/Get queries for non-admins MUST filter by `resource.data.createdByUid == request.auth.uid || resource.data.assignedTechUid == request.auth.uid`.
   - Terminal State Locking: Once `existing().status == 'Entregado'`, non-admin technicians cannot mutate the order.
6. **Financial History & Egreso Restriction (`FinancialTransaction`)**:
   - Technicians (`!isAdmin()`) can ONLY create transactions where `type == 'ingreso'` and `createdByUid == request.auth.uid`. Technicians cannot create `egreso` entries, modify existing transactions, or delete transactions.
   - Technicians can ONLY query/read transactions where `resource.data.createdByUid == request.auth.uid`, preventing access to the general financial history or other users' revenue.
7. **Technician Work Log Isolation (`TechnicianWorkLog`)**:
   - Creation requires `incoming().techUid == request.auth.uid`.
   - List/Get queries for non-admins MUST satisfy `resource.data.techUid == request.auth.uid`.
   - Terminal State Locking: Once `existing().status == 'Entregado'`, non-admin technicians cannot modify the work log.
8. **Temporal & Schema Integrity**: Every entity enforces `hasAll` + `hasOnly` on `create`, action-based `affectedKeys().hasOnly(...)` wrapped by `isValid[Entity](incoming())` on `update`, string `.size()` bounds on every string property, and `request.time` on `createdAt`/`updatedAt`.

---

## 2. The "Dirty Dozen" Payloads

1. **Payload 1 — Privilege Escalation on User Registration**: Authenticated non-admin user attempts to create `/users/tech_1` with `role: "admin"`.
2. **Payload 2 — Shadow Field Injection on ServiceOrder**: Technician attempts to create `/serviceOrders/ord_1` with an extra field `"isVerified": true`.
3. **Payload 3 — Identity Spoofing on FinancialTransaction**: Technician `tech_1` attempts to create `/transactions/tx_1` with `createdByUid: "admin_99"`.
4. **Payload 4 — Unverified Email Spoofing**: User with `email: "juliocporrasp1985@gmail.com"` but `email_verified: false` attempts to read all `/transactions`.
5. **Payload 5 — PII Blanket Leak on Users**: Authenticated technician `tech_1` attempts to `get` `/users/tech_2`.
6. **Payload 6 — Unauthorized Egreso Creation by Technician**: Technician `tech_1` attempts to create `/transactions/tx_2` with `type: "egreso"`.
7. **Payload 7 — Terminal State Bypass on ServiceOrder**: Technician `tech_1` attempts to update `/serviceOrders/ord_delivered` whose current `status` is `"Entregado"`.
8. **Payload 8 — Value Poisoning on Update**: Technician `tech_1` attempts to update `/workLogs/log_1` with `actionTaken` exceeding 600 characters (10,000 chars).
9. **Payload 9 — Path Variable ID Poisoning**: User attempts to create `/serviceOrders/invalid$id!with/slashes` or >128 char ID.
10. **Payload 10 — Timestamp Forgery**: User attempts to create `/workLogs/log_2` with a client backdated `createdAt` instead of `request.time`.
11. **Payload 11 — Immutable Field Mutation on Update**: Admin or technician attempts to change `createdByUid` or `createdAt` during an `update` on `/serviceOrders/ord_1`.
12. **Payload 12 — Unauthorized General History Scraping (`list`)**: Technician `tech_1` attempts an unfiltered `list` on `/transactions` or `/workLogs` belonging to other users.
