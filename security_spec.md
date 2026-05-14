# Security Specification for Fortress AI

## 1. Data Invariants
- An analysis record MUST be owned by a specific authenticated user (`userId`).
- Users can ONLY read and write their own analysis records.
- Citations MUST belong to an analysis record. Access to citations is inherited from the parent analysis ownership.
- `createdAt` and `userId` are immutable after creation.
- `score` must be between 0 and 100.
- `status` must be one of ['pending', 'completed', 'failed'].

## 2. The "Dirty Dozen" Payloads (Test Cases)
1. **Identity Theft**: User A tries to create an analysis with `userId: "UserB"`. (REJECT)
2. **Unauthorized Read**: User A tries to get analysis of User B. (REJECT)
3. **Shadow Update**: User A tries to update status of an analysis they don't own. (REJECT)
4. **Ghost Field**: User A tries to add `isPremium: true` to their analysis doc. (REJECT)
5. **ID Poisoning**: User A tries to create an analysis with a 2KB junk string as ID. (REJECT)
6. **Immutable Breach**: User A tries to change `createdAt` of an existing analysis. (REJECT)
7. **Score Overflow**: User A sets `score: 999`. (REJECT)
8. **Invalid Status**: User A sets `status: "deleted"`. (REJECT)
9. **Orphan Write**: User A tries to create a citation in an analysis they don't own. (REJECT)
10. **Blanket Query**: User A tries to `list` all analyses without a `where` clause for `userId`. (REJECT)
11. **Spoofed Timestamp**: User A sends a manual string for `updatedAt` instead of `request.time`. (REJECT)
12. **Self-Promotion**: User tries to add themselves to an `admins` collection (if it existed) or bypass roles. (REJECT)

## 3. Test Runner (Draft)
A `firestore.rules.test.ts` would verify these constraints using the Firebase Rules Emulator.
- `it('should reject creation if userId does not match auth.uid', ...)`
- `it('should reject updates to immutable fields', ...)`
... (implementation skipped for brevity as per instructions flow)
