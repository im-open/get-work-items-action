import { resolveLatestReleaseReference, validateReference } from '../utils';
import GitReference, { PullRequestReference, ReferenceType } from '../Reference';
import { PossibleError } from '../globals';

let getReleaseTag = {};
let getRef = {};
let getCommit = {};

let octokit = {
  rest: {
    repos: {
      getLatestRelease: () => {
        if (getReleaseTag.isFound) {
          return Promise.resolve({
            data: {
              tag_name: getReleaseTag.tag_name
            }
          });
        }
        return Promise.reject({
          status: 404
        });
      }
    },
    git: {
      getRef: props => {
        if (props?.ref === getRef.lookup) {
          return Promise.resolve({
            data: {
              ref: getRef.ref,
              object: {
                sha: getRef.sha
              }
            }
          });
        }
        return Promise.reject({
          status: 404
        });
      },
      getCommit: props => {
        if (props?.commit_sha === getCommit.lookup) {
          return Promise.resolve({
            data: {
              sha: getCommit.sha
            }
          });
        }
        return Promise.reject({
          status: 404
        });
      }
    }
  }
};

beforeEach(() => {
  getReleaseTag = {
    isFound: true,
    tag_name: 'v1.0.0'
  };
  getRef = {
    lookup: 'heads/main',
    ref: 'refs/heads/main',
    sha: '12345'
  };
  getCommit = {
    lookup: '12345',
    sha: '12345'
  };
});

it('Should not find reference and validate', async () => {
  getRef.lookup = '';
  getCommit.lookup = '';
  const reference = await validateReference(octokit, GitReference.parse('1111111'));
  expect(reference.type).toBe(ReferenceType.unknown);
  expect(reference.isValidated).toBeFalsy();
  expect(reference.value).toBe('1111111');
});

it('Should validate PR ref', async () => {
  const reference = await validateReference(
    {
      rest: {
        ...octokit.rest,
        pulls: {
          get: ({ pull_number }) => ({
            data: {
              head: {
                sha: '12345',
                ref: 'refs/pull/69/merge'
              },
              pull_number
            }
          })
        }
      }
    },
    'refs/pull/69/merge',
    true
  );

  expect(reference.sha).toBe('12345');
  expect(reference).toBeInstanceOf(PullRequestReference);
});

it('Should validate PR branch', async () => {
  getRef.lookup = 'heads/69/merge';
  getRef.ref = 'refs/heads/branch-name-for-pr';
  getRef.sha = '12345';

  const reference = await validateReference(
    {
      rest: {
        ...octokit.rest,
        pulls: {
          get: ({ pull_number }) => ({
            data: {
              head: {
                sha: '12345',
                ref: 'refs/pull/69/merge'
              },
              pull_number
            }
          })
        }
      }
    },
    '69/merge',
    true
  );

  expect(reference.sha).toBe('12345');
  expect(reference).toBeInstanceOf(PullRequestReference);
});

it('Should validate sha reference', async () => {
  getRef.lookup = '';
  getCommit.lookup = '1111111';
  getCommit.sha = '1111111';
  const reference = await validateReference(octokit, GitReference.parse('1111111'));
  expect(reference.value).toBe('1111111');
  expect(reference.type).toBe(ReferenceType.sha);
});

it('Should validate branch ref', async () => {
  const reference = await validateReference(octokit, 'refs/heads/main', true);
  expect(reference.sha).toBe('12345');
});

it('Should validate branch reference', async () => {
  const reference = await validateReference(octokit, GitReference.parse('main'));
  expect(reference.sha).toBe('12345');
});

it('Should validate tag reference', async () => {
  getRef.lookup = 'tags/v1.0.0';
  getRef.ref = 'refs/tags/v1.0.0';
  const reference = await validateReference(octokit, GitReference.parse('v1.0.0'));
  expect(reference.sha).toBe('12345');
  expect(reference.type).toBe(ReferenceType.tag);
});

it('Should not validate if fully qualified reference', async () => {
  const reference = await validateReference(octokit, GitReference.parse('refs/heads/main'));
  expect(reference.isValidated).toBeFalsy();
});

it('Should not validate if empty reference', async () => {
  const reference = await validateReference(octokit, GitReference.parse(''));
  expect(reference.isValidated).toBeFalsy();
});

it('Should return latest release reference', async () => {
  const baseReference = GitReference.Tag('v1.0.1');
  const result = await resolveLatestReleaseReference(octokit, baseReference, true);

  expect(result.value).toBe('refs/tags/v1.0.0');
  expect(result.type).toBe(ReferenceType.tag);
});

it('Should return existing reference and not latest release when not same as main branch', async () => {
  getRef.sha = '12345'; // main branch's sha
  const baseReference = GitReference.Branch('some-branch').validate('2222222');
  const result = await resolveLatestReleaseReference(octokit, baseReference, false, 'main');

  // Returns base reference's sha because not same as main
  expect(result.value).toBe('refs/heads/some-branch');
  expect(result.type).toBe(ReferenceType.branch);
});

it('Should return latest release when reference sha same as default branch', async () => {
  getRef.sha = '12345'; // main branch's sha same as the v1.0.1 tag

  const baseReference = GitReference.Tag('v1.0.1').validate(getRef.sha);
  const result = await resolveLatestReleaseReference(octokit, baseReference, false, 'main');

  // Returns latest release or the commit comparision would be against itself
  expect(result.value).toBe('refs/tags/v1.0.0');
  expect(result.type).toBe(ReferenceType.tag);
});

it('Should throw no release exists on main branch', async () => {
  getRef.sha = '12345'; // main branch's sha same as the v1.0.1 tag
  getReleaseTag.isFound = false;

  const baseReference = GitReference.Tag('v1.0.1').validate(getRef.sha);

  let error;
  try {
    await resolveLatestReleaseReference(octokit, baseReference, false, 'main');
  } catch (e) {
    error = e;
  } finally {
    expect(error).toEqual(
      new PossibleError(
        'Unable to resolve latest release. No published release exists on the repo. Did you mean to attempt to get latest from release?'
      )
    );
  }
});

it('Should throw not validated for reference', async () => {
  const baseReference = GitReference.Tag('v1.0.1');

  let error;
  try {
    await resolveLatestReleaseReference(octokit, baseReference, false, 'main');
  } catch (e) {
    error = e;
  } finally {
    expect(error).toEqual(
      new PossibleError('Missing sha - unable compare base branch with default branch')
    );
  }
});
