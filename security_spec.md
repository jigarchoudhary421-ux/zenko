# Security Specification (Payload-First TDD)

## 1. Data Invariants
1. A Folder or Notebook cannot exist without `ownerId == request.auth.uid` and verified authentication (`email_verified == true`).
2. Every UserProfile is strictly private under `/users/{userId}/private/profile` and inaccessible to any other authenticated or anonymous user.
3. No Folder can reference a non-existent `parentId` (unless `parentId == 'root'`).
4. No Notebook can reference a non-existent `folderId` (unless `folderId == 'root'`).
5. Immutable identity and audit fields (`id`, `ownerId`, `sourceFileName`, `pageCount`, `createdAt`) cannot be altered after creation.
6. All timestamps (`createdAt`, `updatedAt`) must equal `request.time` at creation and update respectively.
7. All arrays (`keyTakeaways`, `sections`, `concepts`, `annotations`) and strings have strict size bounds.

## 2. Dirty Dozen Adversarial Payloads
1. **Cross-User Read/Write**: User B attempts `get`/`create` on `/users/{userA}/notebooks/nb1`.
2. **Owner Spoofing**: User A creates `/users/{userA}/notebooks/nb1` with `ownerId: "userB"`.
3. **Shadow Ghost Field**: User A includes `"isAdmin": true` on Folder or Notebook creation.
4. **Unverified Email Write**: Token has `email_verified: false`.
5. **Orphaned Folder Reference**: Notebook created with `folderId: "missing-folder-id"`.
6. **ID Poisoning**: Document ID contains invalid characters or exceeds 128 chars (`nb/../../admin` or 500-char string).
7. **Invalid Enum Layout**: Notebook created with `layout: "malicious_script"`.
8. **Client-Spoofed Timestamp**: `createdAt` set to past/future client Date instead of `request.time`.
9. **Immutable Field Tampering**: Update attempts to change `ownerId` or `sourceFileName` or `createdAt`.
10. **Unbounded Array Bomb**: `annotations` array contains > 50 items or `sections` > 40 items.
11. **Oversized Title / Summary String**: `title` > 160 chars or `summary` > 6000 chars.
12. **Blanket List Query Bypass**: Querying `/users/{userA}/notebooks` without matching `request.auth.uid`.
