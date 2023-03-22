import { PullRequest } from '@octokit/webhooks-definitions/schema';
import * as core from '@actions/core';
import { context, getOctokit } from '@actions/github';
import { Context, ContextValue, isPullRequest, PossibleError } from './globals';
import {
  getCommits,
  getPRCommits,
  getPullRequest,
  getPullRequestFromSha,
  getRelease,
  ICommit,
  Octokit
} from './github-api';
import { resolveLatestReleaseReference, validateReference } from './utils';
import GitReference, { PullRequestReference, ReferenceType } from './Reference';

// Context specific inputs
// ------------

const failOnUnknownReferenceType = core.getBooleanInput('fail-on-unknown-reference');

const includePRContexts = core.getBooleanInput('include-pr');
const includeReleaseContexts = core.getBooleanInput('include-release');
const onlyUseReleaseContexts = core.getBooleanInput('only-release');
const includeCommits = core.getBooleanInput('include-commits');

const baseReferenceInput = core.getInput('base-reference');
const defaultBranchInput = core.getInput('default-branch', { required: true });

const fallbackToLatest = core.getBooleanInput('fallback-base-reference');
const fallbackToLatestIfDefault = core.getBooleanInput('fallback-base-reference-if-default');

// ------------

function reduceCommits(commits: ICommit[]) {
  // Place newer commits as higher priority
  return commits.reverse().map(({ message }) => message);
}

// https://docs.github.com/en/graphql/reference/objects#pullrequest
async function getContextsFromPullRequest(
  pullRequest: PullRequest,
  octokit?: Octokit
): Promise<Context[]> {
  if (!pullRequest) throw new TypeError('Missing pull request payload');

  const contexts: Context[] = [];

  // https://docs.github.com/en/webhooks-and-events/webhooks/webhook-events-and-payloads#pull_request
  const { title, body, number, commits: commitCount } = pullRequest;

  if (!number) throw new TypeError('Missing pull request number');

  if (includePRContexts) {
    console.info(`Including title and description from PR #${number} [${title}]`);

    // Order is important. Title is top priority
    contexts.push({ value: title, useResolver: false });
    contexts.push(body);
  }
  core.debug(`PR #${number} commit count [${commitCount}]`);

  if (!includeCommits || !octokit) return contexts;

  const commits = await getPRCommits(octokit, number);
  console.info(
    `Found ${commits?.length ?? 0} commits in PR #${number} [${title}]\n${commits
      .map(x => x.sha)
      .join(', ')}`
  );

  return [...contexts, ...reduceCommits(commits)];
}

async function getContextsFromRelease(
  octokit: Octokit,
  reference: GitReference
): Promise<Context[]> {
  const contexts: Context[] = [];

  if (reference.type !== ReferenceType.tag) {
    throw new TypeError(`Reference must be a tag`);
  }

  const release = await getRelease(octokit, reference);
  if (!release) {
    console.warn(`${reference.toString()} does not have an associated release!`);
    return [];
  }
  console.info("Tag is also release! Including release's title and body.");

  if (release.isDraft || release.isPreRelease) {
    core.warning(
      `Release ${reference.short} is draft [${release.isDraft}] or pre-release [${release.isPreRelease}]`
    );
  }

  contexts.push({ value: release.name, useResolver: false });
  contexts.push(release.body);
  return contexts;
}

async function getContextFromCommits(
  octokit: Octokit,
  reference: GitReference
): Promise<ContextValue[]> {
  let baseReference = GitReference.parse(baseReferenceInput || defaultBranchInput);

  if (!fallbackToLatest && !fallbackToLatestIfDefault && !failOnUnknownReferenceType) {
    core.debug(`Parsed base reference ${JSON.stringify(baseReference, undefined, 2)}`);
  }

  if (!fallbackToLatest) {
    baseReference = await validateReference(
      octokit,
      baseReference,
      fallbackToLatestIfDefault || failOnUnknownReferenceType
    );
    core.debug(`Validated [base] reference ${JSON.stringify(baseReference, undefined, 2)}`);
  }

  if (fallbackToLatest || fallbackToLatestIfDefault) {
    baseReference = await resolveLatestReleaseReference(
      octokit,
      baseReference,
      fallbackToLatest,
      defaultBranchInput
    );
  }

  if (baseReference.isEmptyOrUnknown) {
    throw new Error(`Base reference is unknown [${baseReference}]`);
  }

  const baseLog = baseReference.sha || baseReference.short;
  if (!baseLog) {
    console.warn(`Base log is empty, unable to find commits`);
    return [];
  }

  const headLog = reference.sha || reference.short;
  if (!headLog) {
    console.warn(`Head log is empty, unable to find commits`);
    return [];
  }

  const commits = await getCommits(octokit, headLog, baseLog);
  console.info(
    `Found ${
      commits?.length ?? 0
    } commits in using base log [${baseLog}] and head log [${headLog}]\n${commits
      .map(x => x.sha)
      .join(', ')}`
  );
  return reduceCommits(commits);
}

async function getContextsFromReference(
  octokit: Octokit,
  reference: GitReference
): Promise<Context[]> {
  if (reference instanceof PullRequestReference) {
    const pullRequest = await getPullRequest(octokit, reference.pullNumber);
    return await getContextsFromPullRequest(pullRequest as NonNullable<PullRequest>, octokit);
  }

  const pullRequest = reference.isValidated
    ? await getPullRequestFromSha(octokit, reference)
    : undefined;

  if (pullRequest) {
    console.info('Associated PR found!');
    return await getContextsFromPullRequest(pullRequest, octokit);
  }

  console.info('No associated PR found!');
  if (!includeCommits) return [];

  console.info('Attempting to include commits using base reference...');
  return await getContextFromCommits(octokit, reference);
}

export async function getAllContexts(referenceRaw?: string, token?: string): Promise<Context[]> {
  const octokit = token ? getOctokit(token) : undefined;

  if (!referenceRaw && isPullRequest) {
    return await getContextsFromPullRequest(context.payload.pull_request as PullRequest, octokit);
  }

  if (!octokit) {
    console.warn('GitHub token is required when attempting to search for work items by reference');
    return [];
  }

  if (!referenceRaw) {
    throw new PossibleError('No reference of which to identify work items');
  }

  const reference = await validateReference(octokit, referenceRaw, failOnUnknownReferenceType);

  if (reference.isEmptyOrUnknown && failOnUnknownReferenceType) {
    throw new Error(`Reference is unknown [${reference}]`);
  }
  if (reference.isEmpty) return [];
  core.debug(`Validated reference ${JSON.stringify(reference, undefined, 2)}`);

  const contexts: Context[][] = [];

  if (reference.isTag && (includeReleaseContexts || onlyUseReleaseContexts)) {
    contexts.push(await getContextsFromRelease(octokit, reference));
  }
  if (onlyUseReleaseContexts) return contexts.flat();

  contexts.push(await getContextsFromReference(octokit, reference));
  return contexts.flat();
}
