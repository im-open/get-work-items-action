import GitReference, {
  EmptyGitReference,
  PullRequestReference,
  ReferenceType,
  UnknownGitReference
} from '../Reference';

it('Should set tag reference followed by validation', () => {
  const reference = GitReference.Tag(' refs/tags/v1.0.0');
  expect(reference.type).toBe(ReferenceType.tag);
  expect(reference.short).toBe('v1.0.0');
  expect(reference.value).toBe('refs/tags/v1.0.0');
  expect(reference.raw).toBe('refs/tags/v1.0.0');
  expect(reference.ref).toBe('refs/tags/v1.0.0');
  expect(reference.toString()).toBe('tag:refs/tags/v1.0.0');

  expect(reference.isTag).toBeTruthy();
  expect(reference.isKnown).toBeTruthy();

  expect(reference.isBranch).toBeFalsy();
  expect(reference.isEmpty).toBeFalsy();
  expect(reference.isUnknown).toBeFalsy();
  expect(reference.isEmptyOrUnknown).toBeFalsy();
  expect(reference.isValidated).toBeFalsy();

  // Validate
  reference.validate('1232123123');
  expect(reference.isValidated).toBeTruthy();
  expect(reference.sha).toBe('1232123123');
});

it('Should set branch reference followed by validation', () => {
  const reference = GitReference.Branch('refs/heads/v1.0.0');
  expect(reference.type).toBe(ReferenceType.branch);
  expect(reference.short).toBe('v1.0.0');
  expect(reference.value).toBe('refs/heads/v1.0.0');
  expect(reference.toString()).toBe('branch:refs/heads/v1.0.0');

  expect(reference.isBranch).toBeTruthy();
  expect(reference.isKnown).toBeTruthy();

  expect(reference.isTag).toBeFalsy();

  // Validate
  reference.validate('1232123123');
  expect(reference.isValidated).toBeTruthy();
  expect(reference.sha).toBe('1232123123');
});

it('Should parse pull request ref', () => {
  const reference = GitReference.parse('refs/pull/123/merge');
  expect(reference.type).toBe(ReferenceType.pr);
  expect(reference).toBeInstanceOf(PullRequestReference);
  expect(reference.short).toBe('123/merge');
  expect(reference.value).toBe('refs/pull/123/merge');
  expect((reference as PullRequestReference).pullNumber).toBe(123);
  expect(reference.toString()).toBe('pr:refs/pull/123/merge');

  expect(reference.isBranch).toBeFalsy();
  expect(reference.isTag).toBeFalsy();
  expect(reference.isKnown).toBeTruthy();
});

it('Should parse tag ref', () => {
  const reference = GitReference.parse('refs/tags/v1.0.0 ');
  expect(reference.type).toBe(ReferenceType.tag);
  expect(reference.short).toBe('v1.0.0');
  expect(reference.ref).toBe('refs/tags/v1.0.0');
  expect(reference.raw).toBe('refs/tags/v1.0.0');
  expect(reference.value).toBe('refs/tags/v1.0.0');
  expect(reference.isValidatedOrFullyQualified).toBeTruthy();
  expect(reference.isFullyQualified).toBeTruthy();
  expect(reference.isValidated).toBeFalsy();
});

it('Should set tag value', () => {
  const reference = GitReference.Tag('v1.0.0 ');
  expect(reference.type).toBe(ReferenceType.tag);
  expect(reference.short).toBe('v1.0.0');
  expect(reference.ref).toBe('refs/tags/v1.0.0');
  expect(reference.raw).toBe('v1.0.0');
  expect(reference.value).toBe('refs/tags/v1.0.0');
  expect(reference.isValidatedOrFullyQualified).toBeTruthy();
  expect(reference.isFullyQualified).toBeTruthy();
  expect(reference.isValidated).toBeFalsy();
});

it('Should be same when has same short and type', () => {
  const a = GitReference.parse('refs/tags/v1.0.0');
  const b = GitReference.Tag('v1.0.0');
  expect(a.isSame(b)).toBeTruthy();
});

it('Should be same when has same sha', () => {
  const a = GitReference.parse('refs/tags/v1.0.0').validate('12345');
  const b = GitReference.Branch('main').validate('12345');
  expect(a.isSame(b)).toBeTruthy();
});

it('Should not be same when values', () => {
  const a = GitReference.parse('refs/tags/v1.0.1');
  const b = GitReference.Tag('v1.0.0');
  expect(a.isSame(b)).toBeFalsy();
});

it('Should not be same when different sha, but same type', () => {
  const a = GitReference.parse('refs/tags/v1.0.0').validate('2222');
  const b = GitReference.Tag('v1.0.0').validate('12345');
  expect(a.isSame(b)).toBeFalsy();
});

it('Should parse but set as unknown', () => {
  const unknownReference = GitReference.parse('v1.0.0');
  expect(unknownReference.type).toBe(ReferenceType.unknown);
  expect(unknownReference).toBeInstanceOf(UnknownGitReference);
  expect(unknownReference.short).toBe('v1.0.0');
  expect(unknownReference.value).toBe('v1.0.0');

  const emptyReference = GitReference.parse('');
  expect(emptyReference.type).toBe(ReferenceType.unknown);
  expect(emptyReference).toBeInstanceOf(EmptyGitReference);
});

it('Should be empty reference when empty value provided', () => {
  const tagReference = GitReference.Tag('');
  expect(tagReference.type).toBe(ReferenceType.unknown);
  expect(tagReference).toBeInstanceOf(EmptyGitReference);
  expect(tagReference.value).toBe('');
  expect(tagReference.toString()).toBe('unknown:{empty}');

  expect(tagReference.isEmpty).toBeTruthy();
  expect(tagReference.isEmptyOrUnknown).toBeTruthy();
  expect(tagReference.isUnknown).toBeTruthy();
  expect(tagReference.isBranch).toBeFalsy();
  expect(tagReference.isTag).toBeFalsy();
  expect(tagReference.isKnown).toBeFalsy();
  expect(tagReference.isValidated).toBeFalsy();

  const shaReference = GitReference.Sha('');
  expect(shaReference.type).toBe(ReferenceType.unknown);
  expect(shaReference).toBeInstanceOf(EmptyGitReference);

  const branchReference = GitReference.Branch('');
  expect(branchReference.type).toBe(ReferenceType.unknown);
  expect(branchReference).toBeInstanceOf(EmptyGitReference);

  const prReference = GitReference.PullRequest(123, '');
  expect(prReference.type).toBe(ReferenceType.unknown);
  expect(prReference).toBeInstanceOf(EmptyGitReference);
});
