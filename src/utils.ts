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

async function validatePullRequest(octokit: Octokit, pullNumber: number) {
  if (!pullNumber) return null;
  const pullRequest = await getPullRequest(octokit, pullNumber);

  if (!pullRequest) return null;

  return GitReference.PullRequest(pullNumber, pullRequest.head.ref).validate(pullRequest.head.sha);
}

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

  const prReference =
    reference instanceof PullRequestReference
      ? await validatePullRequest(octokit, reference.pullNumber)
      : undefined;

  if (prReference instanceof PullRequestReference) {
    console.info(
      `Reference verified as PR #${prReference.pullNumber} with branch [${prReference.short}]!`
    );
    return prReference;
  }

  const tagReference =
    reference.isUnknown || reference.isTag
      ? await getTagReference(octokit, reference.short)
      : undefined;

  if (tagReference?.isTag) {
    console.info('Reference verified as tag!');
    return tagReference;
  }

  console.info('Not identified as tag, attempting lookup as branch...');

  const branchReference =
    reference.isUnknown || reference.isBranch
      ? await getBranchReference(octokit, reference.short)
      : undefined;

  const pullNumber =
    branchReference?.isBranch || reference.isUnknown
      ? parsePullNumberFromShortReference(reference.short)
      : undefined;
  const prReferenceFromBranch = pullNumber
    ? await validatePullRequest(octokit, pullNumber)
    : undefined;

  if (prReferenceFromBranch instanceof PullRequestReference) {
    console.info(
      `Reference verified as PR #${prReferenceFromBranch.pullNumber} with branch [${prReferenceFromBranch.short}]!`
    );
    return prReferenceFromBranch;
  }

  if (branchReference?.isBranch) {
    console.info('Reference verified as branch!');
    return branchReference;
  }

  console.info('Not identified as branch, attempting lookup as a sha...');

  if (!(await hasCommit(octokit, reference.short))) {
    console.warn('Unable to identify reference!');
    return GitReference.Unknown(reference.short);
  }

  console.info('Reference verified as a sha!');
  return GitReference.Sha(reference.short);
}

export async function resolveLatestReleaseReference(
  octokit: Octokit,
  reference: GitReference,
  fallbackToLatest: boolean,
  defaultBranch?: string
): Promise<GitReference> {
  const noLatestReleaseError = new PossibleError(
    'Unable to resolve latest release. No published release exists on the repo. Did you mean to attempt to get latest from release?'
  );
  const handleNoLatestRelease = () => {
    throw noLatestReleaseError;
  };

  if (fallbackToLatest) {
    return (await getLatestReleaseReference(octokit)) ?? handleNoLatestRelease();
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

  const latestReleaseReference = await getLatestReleaseReference(octokit);
  if (!latestReleaseReference) {
    throw noLatestReleaseError;
  }

  core.warning(
    `Default branch and base branch have the same head sha. Using latest release [${latestReleaseReference.short}]...`
  );

  return latestReleaseReference;
}
