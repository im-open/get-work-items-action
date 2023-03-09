import * as core from '@actions/core';
import { PullRequest } from '@octokit/webhooks-definitions/schema';
import { IContext, Reference, ReferenceType } from './globals';
import {
  Octokit,
  getBranch,
  getPullRequest,
  getRelease,
  getTag,
  getPRCommitContexts,
  getCommitContexts
} from './api-utils';
import { context } from '@actions/github';
import { parsePullNumberFromReferenceValue } from './utils';

interface ContextOptions {
  includeCommits?: boolean;
}

// https://docs.github.com/en/webhooks-and-events/webhooks/webhook-events-and-payloads#pull_request
export async function getContextsFromPullRequest(
  pullRequest: PullRequest,
  octokit?: Octokit,
  { includeCommits = false }: ContextOptions = {}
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

async function findContextsFromUnknownReference(
  referenceValue: string,
  octokit: Octokit,
  options: ContextOptions
): Promise<IContext[]> {
  if (!octokit) return [];

  const { includeCommits } = options;
  const contexts: IContext[] = [];

  console.info(`Attempting to lookup unknown reference [${referenceValue}] by release name...`);
  const release = await getRelease(octokit, referenceValue);
  if (release) {
    console.info(`Reference identified as release!`);
    contexts.push(release.name as IContext);
    contexts.push(release.body as IContext);
  }

  if (!includeCommits && release) return contexts;
  if (!release) {
    console.info(`Release [${referenceValue}] not found, attempting lookup as tag...`);
  }

  const tag = await getTag(octokit, release?.tag_name ?? referenceValue);
  let sha = tag?.object.sha;
  if (tag && !release) console.info(`Reference identified as tag!`);

  if (!tag) {
    console.debug(`Tag [${referenceValue}] not found, attempting lookup as branch...`);
    const branch = await getBranch(octokit, referenceValue);
    sha = branch ? referenceValue : undefined;
  }

  if (!tag && sha) {
    console.info(`Reference identified as branch!`);
  }

  const pullNumber = parsePullNumberFromReferenceValue(referenceValue);
  if (!sha && pullNumber) {
    console.debug(`Branch [${referenceValue}] not found, identified as PR branch!`);
    const pullRequest = await getPullRequest(octokit, pullNumber);
    return await getContextsFromPullRequest(
      pullRequest as NonNullable<PullRequest>,
      octokit,
      options
    );
  }

  if (!sha) {
    console.debug(`PR branch [${referenceValue}] not found, attempting lookup as sha...`);
    // TODO: how do you get commits from just a single sha?  You would have to first see if it was a merged sha
  }

  const commits = await getCommitContexts(octokit, sha ?? referenceValue);

  // Keep release body (if exists) at the beginning of the array
  return [...contexts, ...commits];
}

export async function getContextsFromReference(
  reference: Reference,
  octokit: Octokit,
  options: ContextOptions = { includeCommits: false }
): Promise<IContext[]> {
  const { value: referenceValue, type: referenceType } = reference;

  const pullNumber = parsePullNumberFromReferenceValue(referenceValue);
  if (referenceType === ReferenceType.pr && pullNumber) {
    core.debug(`Reference identified as a PR`);
    const pullRequest = await getPullRequest(octokit, pullNumber);
    return await getContextsFromPullRequest(
      pullRequest as NonNullable<PullRequest>,
      octokit,
      options
    );
  }

  if (referenceType === ReferenceType.branch) {
    console.info(`Search for work items by branch [${referenceValue}]`);
    const branch = await getTag(octokit, referenceValue);
    if (!branch) throw new TypeError(`Branch [${referenceValue}] is not found`);
    return await getCommitContexts(octokit, branch.object.sha);
  }

  if (referenceType === ReferenceType.tag) {
    console.info(`Search for work items by tag [${referenceValue}]`);
    const tag = await getTag(octokit, referenceValue);
    if (!tag) throw new TypeError(`Tag [${referenceValue}] is not found`);
    return await getCommitContexts(octokit, tag.object.sha);
  }

  return await findContextsFromUnknownReference(referenceValue, octokit, options);
}
