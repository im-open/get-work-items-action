import * as core from '@actions/core';
import {PullRequest} from '@octokit/webhooks-definitions/schema';
import {IContext, Reference, ReferenceType} from './globals';
import {
  getCommitContexts,
  getLatestMergedPR,
  getLatestRelease,
  getPRCommitContexts,
  getPullRequest,
  getRelease,
  Octokit
} from './api-utils';
import {context} from '@actions/github';
import {identifyReference} from "./identify";

interface ContextOptions {
  includeCommits?: boolean;
  baseReferenceValue?: string;
  defaultBranch?: string;
  fallBackToLatest?: boolean;
}

// https://docs.github.com/en/webhooks-and-events/webhooks/webhook-events-and-payloads#pull_request
// https://docs.github.com/en/graphql/reference/objects#pullrequest
export async function getContextsFromPullRequest(
  pullRequest: PullRequest,
  octokit?: Octokit,
  includeCommits = false
): Promise<IContext[]> {
  if (!pullRequest) {
    throw new TypeError('Context is not that of a PR');
  }
  const { title, body, number, commits: commitCount } = pullRequest;
  console.info(
    `Searching context within PR #${context.payload.pull_request?.number} [${title}]...`
  );
  core.debug(`PR #${number} commit count [${commitCount}]`);

  // Order is important. Title is top priority
  const contexts = [title, body] as IContext[];
  if (!includeCommits || !octokit) return contexts;

  const commits = await getPRCommitContexts(octokit, number);
  // Keep title and body at the beginning of the array
  return [...contexts, ...commits];
}

export async function getContextsFromReference(
  referenceValue2: string,
  octokit: Octokit,
  options: ContextOptions = {}
): Promise<IContext[]> {
  const { baseReferenceValue, includeCommits, fallBackToLatest, defaultBranch } = options;

  const parsedReference = await identifyReference(octokit, referenceValue2, true);
  core.debug(`Parsed reference ${JSON.stringify(parsedReference, undefined, 2)}`);

  if (parsedReference.type === ReferenceType.unknown) {
    throw new Error('Unable to identify reference!');
  }
  console.info(`Identified reference [${referenceValue2}] as type ${parsedReference.type}...`);

  if (parsedReference.type === ReferenceType.pr && parsedReference.pullNumber) {
    const pullRequest = await getPullRequest(octokit, parsedReference.pullNumber);
    return await getContextsFromPullRequest(
      pullRequest as NonNullable<PullRequest>,
      octokit,
      includeCommits
    );
  }

  const contexts: IContext[] = [];

  const release = parsedReference.type === ReferenceType.tag
    ? await getRelease(octokit, parsedReference.value)
    : undefined;

  if (release) {
      console.info("Tag is also release! Including release's title and body.");
      contexts.push(release.name as IContext);
      contexts.push(release.body as IContext);
    if (!includeCommits) return contexts;
  }

  const baseReference = await identifyBaseReference(octokit, baseReferenceValue, defaultBranch, fallBackToLatest);
  const baseLog = baseReference.branch || baseReference.sha || baseReference.value;
  if (!baseLog) {
    throw new Error(`Base log is empty, unable to find commits`);
  }

  let headLog = parsedReference.branch || parsedReference.sha || parsedReference.value;
  if (!headLog) {
    throw new Error(`Head log is empty, unable to find commits`);
  }

  const commits = await getCommitContexts(octokit, headLog, baseLog);
  // Keep release body (if exists) at the beginning of the array
  return [...contexts, ...commits];
}

async function identifyBaseReference(
  octokit: Octokit,
  reference: string,
  defaultBranch?: string,
  fallBackToLatest?: boolean
): Promise<Reference> {
  // TODO: do we really need now iTagLookupSha?  Since we know now that we can use a tag, a branch or a sha in the commit compareisons
  let baseReference = await identifyReference(octokit, reference, false);
  core.debug(`Parsed base reference ${JSON.stringify(baseReference, undefined, 2)}`);

  if (baseReference.type === ReferenceType.unknown) {
    throw new Error('Unable to identify base reference!');
  }
  if (baseReference.type === ReferenceType.pr) {
    throw new Error(`Cannot have a PR [${baseReference.ref}] as the base reference`);
  }

  // TODO: can defaultBranch be expected to never be undefined?

  // Cannot have main as base. Must use latest release or latest merge.
  if (defaultBranch && fallBackToLatest && baseReference.value === defaultBranch || baseReference.branch == defaultBranch) {
    const release = await getLatestRelease(octokit);
    if (release) {
      return {
        value: release.tag_name,
        type: ReferenceType.tag
      };
    }
    const pullRequest = await getLatestMergedPR(octokit, defaultBranch);
    if (pullRequest) {
      return {
        value: pullRequest.head.sha,
        sha: pullRequest.head.sha,
        type: ReferenceType.sha
      }
    }
  }

  // TODO: if not fallback, but default branch name, throw error?
  // TODO: revert put at top
  return baseReference;
}
