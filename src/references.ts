import * as core from '@actions/core';
import {
  getBranchReference,
  getLatestReleaseReference,
  getPullRequest,
  getTagReference,
  hasCommit,
  Octokit
} from './github-api';
import GitReference, { parsePullNumberFromReferenceValue, PullRequestReference } from './Reference';

export async function validateReference(
  octokit: Octokit,
  raw?: string | GitReference
): Promise<GitReference> {
  if (!raw) return GitReference.Unknown();
  const reference = raw instanceof GitReference ? raw : GitReference.parse(raw);

  if (reference.isEmpty) return reference;
  if (reference.isNotUnknown && reference.isValidated) {
    return reference;
  }

  // TODO: change all of these to core.debug because they will show up duplicate
  console.info(`Attempting to identify reference [${raw}]...`);

  const tagReference =
    reference.isUnknown || reference.isTag
      ? await getTagReference(octokit, reference.value)
      : undefined;

  if (tagReference) {
    console.info('Reference identified as tag!');
    return tagReference;
  }

  const pullNumber = parsePullNumberFromReferenceValue(reference.value);
  const isPullRequest =
    (reference.isBranch && pullNumber) || reference instanceof PullRequestReference;
  const pullRequest =
    isPullRequest && pullNumber ? await getPullRequest(octokit, pullNumber) : undefined;

  if (pullRequest && pullNumber) {
    const prReference = GitReference.PullRequest(pullNumber, pullRequest.head.ref).validate(
      pullRequest.head.sha
    );

    console.info('Reference identified as PR branch!');
    return prReference;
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

  if (reference.isNotUnknown && !reference.sha) {
    console.warn(`Unable to identify reference of type [${reference.type}]!`);
    return GitReference.Unknown(reference.value);
  }

  if (!(await hasCommit(octokit, reference))) {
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
  defaultBranch?: string
): Promise<GitReference> {
  if (!fallbackToLatest) {
    const releaseReference = await getLatestReleaseReference(octokit);
    if (!releaseReference)
      throw new Error(`No latest release on repo. Cannot fallback base reference [${reference}].`);
    return releaseReference;
  }

  if (!defaultBranch) {
    throw new Error(`Missing default branch. Must provide inorder to fallback to latest release.`);
  }

  const defaultBranchReference = await validateReference(octokit, defaultBranch);
  core.debug(
    `Validated default base reference ${JSON.stringify(defaultBranchReference, undefined, 2)}`
  );

  if (defaultBranchReference.isEmptyOrUnknown) {
    throw new Error(
      `Unable to fallback base reference! Using an unknown default branch [${defaultBranch}].`
    );
  }

  if (defaultBranchReference.sha !== reference.sha) {
    return reference;
  }

  const releaseReference = await getLatestReleaseReference(octokit);
  if (!releaseReference)
    throw new Error(`No latest release on repo. Cannot fallback base reference [${reference}].`);

  return releaseReference;
}
