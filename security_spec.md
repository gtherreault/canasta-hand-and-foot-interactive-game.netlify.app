# Firestore Security Specification — Canasta Hand & Foot

## 1. Data Invariants
1. **Strict Ownership & Verified Identity**: Every document under `/users/{userId}` and its subcollections (`humanPlayers`, `savedTeams`, `botOverrides`) can only be read, listed, created, updated, or deleted by an authenticated user whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **Master Gate Relational Sync**: Every subcollection document (`humanPlayers`, `savedTeams`, `botOverrides`) requires the parent `/users/{userId}` document to exist and belong to `request.auth.uid`.
3. **Zero PII Exposure**: No email, phone, or address fields are stored in Firestore. All reads are strictly owner-scoped (never blanket `isSignedIn()`).
4. **Validation Blueprint & Anti-Update-Gap**: Every `create` and `update` invokes its standalone `isValid*()` helper checking exact allowed/required keys (`hasAll` + `hasOnly`), exact field types, `.size()` bounds on every string, regex patterns on IDs, immutable `ownerId` and `createdAt`, and server-enforced `request.time` timestamps.
5. **Path Variable Hardening**: All single-document operations (`get`, `create`, `update`, `delete`) validate document ID path variables with `isValidId()`.
6. **Secure List Queries**: Every `allow list` validates `resource.data.ownerId == request.auth.uid` so queries cannot bypass rule-side scoping.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Reading or writing `/users/u1/humanPlayers/hp1` with `request.auth == null`.
2. **Unverified Email Spoof**: Writing `/users/u1/humanPlayers/hp1` with `request.auth.uid == 'u1'` and `email_verified: false`.
3. **Cross-User Read (PII/Private Access)**: User `u2` attempting `get` or `list` on `/users/u1/humanPlayers`.
4. **Identity Spoofing on Create**: User `u1` creating `/users/u1/humanPlayers/hp1` with `ownerId: 'u2'`.
5. **Shadow / Ghost Field Injection**: Creating a `HumanPlayer` with an extra undeclared field `{ isAdmin: true }`.
6. **Orphaned Subcollection Write**: Creating `/users/u1/savedTeams/t1` before `/users/u1` exists.
7. **ID Poisoning**: Creating `/users/u1/savedTeams/invalid$id..with..spaces` or a >128-char ID.
8. **String Length Overflow (Denial of Wallet)**: Creating a `SavedTeamName` with `name` of 200 characters (exceeds `maxLength: 24`).
9. **Invalid Enum Injection**: Creating a `SavedTeamName` with `category: 'superadmin'` (must be `'human'` or `'bot'`).
10. **Immutable Field Tampering**: Updating a `HumanPlayer` to change `ownerId`, `createdAt`, or `isHumanProfile`.
11. **Client-Spoofed Timestamp**: Creating or updating a document with a backdated `updatedAt` instead of `request.time`.
12. **Bot Slot ID Spoofing**: Creating `/users/u1/botOverrides/bot_99` or setting `botId: 'bot_99'` (must match `^bot_([0-9]|1[0-5])$` and equal path `{botId}`).
