# Security Specification — VerveScale SMM Panel

## 1. Data Invariants
1. **Identity Integrity (`users/{userId}`)**: A user profile document can only be created when `request.auth.uid == userId`, `incoming().uid == request.auth.uid`, and `incoming().role == 'user'` (self-assigned `'admin'` is forbidden).
2. **PII Isolation**: `users/{userId}` contains `email` and financial metrics (`balance`, `totalSpent`). `get` is restricted to `isOwner(userId) || isAdmin()`, and `list` is restricted to `isAdmin()`.
3. **Order Ownership & State Machine (`orders/{orderId}`)**: An order must bind `userId == request.auth.uid`, start with `status == 'Pending'`, and enforce terminal state locking once `status` becomes `'Completed'` or `'Cancelled'` (unless modified by `isAdmin()`).
4. **Immutable Financial Ledger (`transactions/{txId}`)**: Transaction entries cannot be modified or deleted by regular users (`allow update, delete: if isAdmin()`).
5. **Custom Service Attribution (`services/{serviceId}`)**: Custom services must attribute `createdBy == request.auth.uid` on creation; only the creator or an admin may update or delete them.
6. **Creative Ownership (`creatives/{creativeId}`)**: Saved layered SVG creatives must bind `userId == request.auth.uid` and enforce strict byte/character size caps (`<= 500000`).
7. **Temporal Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time` on creation/mutation, and `createdAt` is immutable on update.
8. **ID Poisoning Guard**: Every single-document operation validates `isValidId(docId)` (`^[a-zA-Z0-9_\\-]+$`, length `<= 128`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Assigned Admin Escalation**: `POST /users/{uid}` with `role: "admin"` -> **PERMISSION_DENIED**.
2. **Shadow Field Injection on User Create**: `POST /users/{uid}` with extra field `isVip: true` -> **PERMISSION_DENIED**.
3. **Cross-User Order Spoofing**: `POST /orders/{orderId}` with `userId: "victim_uid"` while authenticated as `"attacker_uid"` -> **PERMISSION_DENIED**.
4. **Terminal Order Mutation**: `PATCH /orders/{orderId}` changing `status` after `existing().status == "Completed"` -> **PERMISSION_DENIED**.
5. **Order Status Shortcut on Create**: `POST /orders/{orderId}` with `status: "Completed"` instead of `"Pending"` -> **PERMISSION_DENIED**.
6. **Negative Balance Poisoning**: `PATCH /users/{uid}` setting `balance: -500` -> **PERMISSION_DENIED**.
7. **ID Poisoning Attack**: `POST /orders/bad$id..slash` -> **PERMISSION_DENIED**.
8. **Unverified Email Admin Spoof**: Request with `token.email == "suntechnology522@gmail.com"` and `token.email_verified == false` -> **PERMISSION_DENIED**.
9. **Blanket Order List Scrape**: `LIST /orders` without `where('userId', '==', uid)` -> **PERMISSION_DENIED**.
10. **Immutable Ledger Tampering**: `PATCH /transactions/{txId}` changing `amount` as a regular user -> **PERMISSION_DENIED**.
11. **Oversized SVG Payload (Denial of Wallet)**: `POST /creatives/{id}` with `svgContent` > 500,000 chars -> **PERMISSION_DENIED**.
12. **Client-Forged Timestamp**: `POST /orders/{id}` with `createdAt` != `request.time` -> **PERMISSION_DENIED**.
