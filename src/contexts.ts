import * as core from '@actions/core';
import { PullRequest } from '@octokit/webhooks-definitions/schema';
import { getBranch, getCommitContexts, getRelease, getTag, Octokit } from './api-utils';

export type IContext = string;

interface ContextOptions {
  includeCommits?: boolean;
}

export enum ReferenceType {
  unknown = 'unknown',
  branch = 'branch',
  tag = 'tag'
}

export async function getContextsFromPullRequest(
  pullRequest: PullRequest,
  octokit?: Octokit,
  { includeCommits = false }: ContextOptions = {}
): Promise<IContext[]> {
  if (!pullRequest) {
    throw new TypeError('Context is not that of a PR');
  }

  // https://docs.github.com/en/webhooks-and-events/webhooks/webhook-events-and-payloads#pull_request
  const { title, body, merge_commit_sha, head } = pullRequest;
  core.debug(`PR merge commit sha [${merge_commit_sha}]`);
  core.debug(`PR head sha [${head?.sha}]`);

  // Order is important. Title is top priority
  const contexts = [title, body] as IContext[];

  if (!includeCommits || !octokit || !merge_commit_sha) return contexts;

  const commits = await getCommitContexts(octokit, merge_commit_sha);

  // Keep title and body at the beginning of the array
  return [...contexts, ...commits];
}

async function findContextsFromUnknownReference(
  reference: string,
  octokit: Octokit,
  { includeCommits }: ContextOptions
): Promise<IContext[]> {
  if (!octokit) return [];

  const contexts: IContext[] = [];

  console.info(`Attempting to lookup unknown reference [${reference}] by release name`);
  const release = await getRelease(octokit, reference);
  if (release) {
    contexts.push(release.name as IContext);
    contexts.push(release.body as IContext);
  }

  if (!includeCommits && release) return contexts;
  if (!release) {
    console.info(`Release [${reference}] not found, attempting lookup as tag`);
  }

  const tag = await getTag(octokit, release ? release.tag_name : reference);
  if (!tag) {
    console.debug(`Tag [${reference}] not found, attempting lookup as branch`);
  }

  const branch = await getBranch(octokit, reference);
  if (!branch) {
    console.debug(`Branch [${reference}] not found, attempting lookup as sha`);
  }

  const sha = tag?.object.sha ?? branch?.object.sha ?? reference;
  const commits = await getCommitContexts(octokit, sha);

  // Keep body at the beginning of the array
  return [...contexts, ...commits];
}

export async function getContextsFromReference(
  rawReference: string,
  octokit: Octokit,
  options: ContextOptions = { includeCommits: false }
): Promise<IContext[]> {
  let referenceType: ReferenceType = ReferenceType.unknown;

  if (rawReference.startsWith('refs/head/')) {
    referenceType = ReferenceType.branch;
  }
  if (rawReference.startsWith('refs/tags/')) {
    referenceType = ReferenceType.tag;
  }

  const reference =
    referenceType === ReferenceType.unknown
      ? rawReference
      : rawReference.replace(/^refs\/(heads|tags)\//gi, '').trim();

  if (referenceType === ReferenceType.branch) {
    console.info(`Search for work items by branch [${reference}]`);
    const branch = await getTag(octokit, reference);
    if (!branch) throw new TypeError(`Branch [${reference}] is not found`);
    return await getCommitContexts(octokit, branch.object.sha);
  }

  if (referenceType === ReferenceType.tag) {
    console.info(`Search for work items by tag [${reference}]`);
    const tag = await getTag(octokit, reference);
    if (!tag) throw new TypeError(`Tag [${reference}] is not found`);
    return await getCommitContexts(octokit, tag.object.sha);
  }

  return await findContextsFromUnknownReference(reference, octokit, options);
}
