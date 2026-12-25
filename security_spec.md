# Firestore Security Specification — Canasta Hand & Foot

## 1. Data Invariants
1. **Strict Ownership & Verified Identity (Cloud Save)**: Every document under `/users/{userId}` and its subcollections (`humanPlayers`, `savedTeams`, `botOverrides`, `matchLogs`) can only be read, listed, created, updated (where permitted; `matchLogs` is append-only / immutable), or deleted by an authenticated user whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **Master Gate Relational Sync**: Every subcollection document (`humanPlayers`, `savedTeams`, `botOverrides`, `matchLogs`) requires the parent `/users/{userId}` document to exist and belong to `request.auth.uid`.
3. **Zero PII Exposure & Secure Scoped Queries**: No email, phone, or address fields are stored in `/users`, `/rooms`, or `/tournaments`. `/tournaments` forbids `list` queries (`allow list: if false;`), and `/rooms` enforces `allow list: if isSignedIn() && request.auth.uid in resource.data.memberUids;` so players can only list their own seated games in progress and can never scrape other tables.
4. **Validation Blueprint & Anti-Update-Gap**: Every `create` and `update` invokes its standalone `isValid*()` helper checking exact allowed/required keys (`hasAll` + `hasOnly`), exact field types, `.size()` bounds on every string and array, regex patterns on IDs, immutable `ownerId`/`hostUid`/`createdAt`, and server-enforced `request.time` timestamps.
5. **Action-Based Room Transitions & Terminal State Locking**: Updates to `/rooms/{roomCode}` are partitioned into explicit actions (lobby seat join, host lobby config/start, active member move with `gameVersion == existing().gameVersion + 1`, host-only pause/resume/cancel restricted to `status`, `hostActive`, `updatedAt`, and seated member quick reaction restricted to `lastReaction`, `updatedAt` with `senderUid == request.auth.uid` and strict 8-key allowlist). Once `status == 'FINISHED'` or `status == 'CANCELLED'`, the room document is permanently locked against further edits.
6. **Bounded Arrays & Idempotent Tournament Stats**: `seats` is strictly `size() == 4`, `memberUids` is `1..4`, and `recordedMatchIds` is `<= 200` with monotonic `matchesRecorded >= existing().matchesRecorded`.
7. **Strict Admin-Only Feedback Inbox (PII Isolation)**: `/feedback/{feedbackId}` stores player-submitted `name`, `email`, `country`, and `message`. Any authenticated user (including Anonymous Auth) may `create` a validated feedback entry with `authorUid == request.auth.uid`, `status == 'new'`, and `createdAt == request.time`, while `get`, `list`, `update`, and `delete` are strictly restricted to the verified app admin (`request.auth.token.email_verified == true` and `jginteractivegaming@gmail.com` / owner account).

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Reading or writing `/users/u1/humanPlayers/hp1`, `/rooms/K7M4`, or `/feedback/fb_1` with `request.auth == null`.
2. **Unverified Email Spoof on Cloud Save / Admin Inbox**: Writing `/users/u1/humanPlayers/hp1` or reading `/feedback` with `email_verified: false`.
3. **Cross-User Read (PII/Private Access)**: User `u2` attempting `get` or `list` on `/users/u1/humanPlayers` or any non-admin attempting `get` or `list` on `/feedback`.
4. **Identity Spoofing on Create**: User `u1` creating `/rooms/K7M4` with `hostUid: 'u2'`, `/tournaments/rimouski` with `ownerUid: 'u2'`, or `/feedback/fb_1` with `authorUid: 'u2'`.
5. **Shadow / Ghost Field Injection**: Creating a `HumanPlayer`, `MultiplayerRoom`, `MultiplayerTournament`, or `PlayerFeedback` with an extra undeclared field `{ isAdmin: true }`.
6. **Orphaned Subcollection Write**: Creating `/users/u1/savedTeams/t1` before `/users/u1` exists.
7. **ID Poisoning**: Creating `/rooms/invalid-code!!`, `/tournaments/UPPER_BAD`, `/feedback/bad id!!`, or >128-char IDs.
8. **String/Array Overflow (Denial of Wallet)**: Creating a `MultiplayerRoom` with `team1Name` > 24 chars, `seats.size() == 5`, `memberUids.size() == 5`, or `PlayerFeedback` with `message.size() > 1500`.
9. **Non-Member Gameplay / Guest Host-Control Tampering**: User `u9` (not in `memberUids`) attempting to update `state` on a `PLAYING` room `/rooms/K7M4`, or a non-host guest attempting to pause/resume/cancel a room.
10. **Terminal State Violation**: Attempting to update `/rooms/K7M4` after `existing().status == 'FINISHED'` or `existing().status == 'CANCELLED'`.
11. **Client-Spoofed Timestamp**: Creating or updating any document with a backdated `createdAt`/`updatedAt` instead of `request.time`.
12. **Collection Scraping**: Attempting unrestricted `list` on `/rooms` (for rooms not containing caller's UID), `/tournaments`, or `/feedback` as a non-admin user.
