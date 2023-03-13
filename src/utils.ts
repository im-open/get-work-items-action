import * as core from '@actions/core';
import {
  getBranchReference,
  getLatestReleaseReference,
  getPullRequest,
  getTagReference,
  hasCommit,
  Octokit
} from './github-api';
import GitReference, { parsePullNumberFromShortReference, PullRequestReference } from './Reference';
import { PossibleError } from './globals';

export async function validateReference(
  octokit: Octokit,
  raw?: string | GitReference,
  force = false
): Promise<GitReference> {
  if (!raw) return GitReference.Unknown();
  const reference = raw instanceof GitReference ? raw : GitReference.parse(raw);

  if (reference.isEmpty || (!force && reference.isValidatedOrFullyQualified)) {
    return reference;
  }

  console.info(`Attempting to identify reference [${raw}]...`);
  core.debug(`Validating reference ${JSON.stringify(reference, undefined, 2)}`);

  const tagReference =
    reference.isUnknown || reference.isTag
      ? await getTagReference(octokit, reference.value)
      : undefined;

  if (tagReference) {
    console.info('Reference identified as tag!');
    return tagReference;
  }

  console.info('Not identified as tag, attempting lookup as branch...');

  const branchReference =
    reference.isUnknown || reference.isBranch
      ? await getBranchReference(octokit, reference.value)
      : undefined;

  if (branchReference) {
    console.info('Reference identified as branch!');
    return branchReference;
  }

  const possiblePullRequest =
    reference instanceof PullRequestReference || reference.isBranch || reference.isUnknown;
  const pullNumber = parsePullNumberFromShortReference(reference.short);

  const pullRequest =
    possiblePullRequest && pullNumber ? await getPullRequest(octokit, pullNumber) : undefined;

  if (pullRequest && pullNumber) {
    const prReference = GitReference.PullRequest(pullNumber, pullRequest.head.ref).validate(
      pullRequest.head.sha
    );

    console.info('Reference identified as PR branch!');
    return prReference;
  }

  console.info('Not identified as branch, attempting lookup as a sha...');

  if (!(await hasCommit(octokit, reference.value))) {
    console.warn('Unable to identify reference!');
    return GitReference.Unknown(reference.value);
  }

  console.info('Reference identified as a sha!');
  return GitReference.Sha(reference.value);
}

export async function resolveLatestReleaseReference(
  octokit: Octokit,
  reference: GitReference,
  fallbackToLatest: boolean,
  defaultBranch?: string // TODO: change to defaultReference?
): Promise<GitReference> {
  const latestReleaseReference = await getLatestReleaseReference(octokit);
  if (!latestReleaseReference) {
    throw new PossibleError(
      `Unable to resolve latest release. No published release exists on the repo.`
    );
  }

  if (fallbackToLatest) {
    return latestReleaseReference;
  }

  if (reference.isEmptyOrUnknown) {
    throw new TypeError(`Base reference cannot be empty or unknown`);
  }

  if (!defaultBranch) {
    throw new TypeError(
      `Missing default branch. Must provide inorder to fallback to latest release.`
    );
  }

  const defaultBranchReference = await validateReference(octokit, defaultBranch, true);
  core.debug(
    `Validated [default] base reference ${JSON.stringify(defaultBranchReference, undefined, 2)}`
  );

  if (defaultBranchReference.isEmptyOrUnknown) {
    throw new Error(
      `Unable to fallback base reference! Using an unknown default branch [${defaultBranch}].`
    );
  }

  if (!defaultBranchReference.isValidated || !reference.isValidated) {
    throw new PossibleError(`Missing sha - unable compare base branch with default branch`);
  }

  if (!defaultBranchReference.isSame(reference)) {
    return reference;
  }

  core.warning(
    `Default branch and base branch have the same head sha. Using latest release [${latestReleaseReference.short}]...`
  );

  return latestReleaseReference;
}
