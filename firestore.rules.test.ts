// Security Rule Verification Spec for FolioInk Firestore Rules
// Evaluates the Dirty Dozen adversarial payloads against firestore.rules invariants.

export interface DirtyDozenCase {
  id: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  rationale: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01-cross-user-access',
    targetPath: '/users/user_a/notebooks/nb_1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'User B cannot read User A notebook because isOwner(userId) fails.'
  },
  {
    id: 'DD-02-owner-spoofing',
    targetPath: '/users/user_a/notebooks/nb_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Payload ownerId != userId is rejected by isValidNotebook.'
  },
  {
    id: 'DD-03-shadow-ghost-field',
    targetPath: '/users/user_a/folders/fld_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Extra keys like isAdmin are blocked by data.keys().hasOnly(...).'
  },
  {
    id: 'DD-04-unverified-email',
    targetPath: '/users/user_a/folders/fld_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isVerifiedUser() mandates request.auth.token.email_verified == true.'
  },
  {
    id: 'DD-05-orphaned-folder-ref',
    targetPath: '/users/user_a/notebooks/nb_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Non-root folderId requires exists() on parent folder document.'
  },
  {
    id: 'DD-06-id-poisoning',
    targetPath: '/users/user_a/notebooks/' + 'x'.repeat(200),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId enforces <= 128 chars and ^[a-zA-Z0-9_\\-]+$.'
  },
  {
    id: 'DD-07-invalid-layout-enum',
    targetPath: '/users/user_a/notebooks/nb_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'layout must be in [cornell, lined, dotgrid, graph, blank].'
  },
  {
    id: 'DD-08-spoofed-timestamp',
    targetPath: '/users/user_a/folders/fld_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'createdAt and updatedAt must strictly equal request.time.'
  },
  {
    id: 'DD-09-immutable-tampering',
    targetPath: '/users/user_a/notebooks/nb_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'affectedKeys().hasOnly(...) and immutable checks block ownerId/sourceFileName changes.'
  },
  {
    id: 'DD-10-unbounded-array-bomb',
    targetPath: '/users/user_a/notebooks/nb_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'sections <= 40, concepts <= 25, annotations <= 50, keyTakeaways <= 15.'
  },
  {
    id: 'DD-11-oversized-string',
    targetPath: '/users/user_a/notebooks/nb_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'title <= 160 chars, summary <= 6000 chars, plainEnglishSummary <= 6000 chars.'
  },
  {
    id: 'DD-12-blanket-list-bypass',
    targetPath: '/users/user_a/notebooks',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    rationale: 'allow list requires isOwner(userId) && resource.data.ownerId == request.auth.uid.'
  }
];
