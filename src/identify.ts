import {PullRequest} from "@octokit/webhooks-definitions/schema";
import * as core from "@actions/core";
import {Reference, ReferenceType} from "./globals";

import {
  getBranch,
  getBranchesFromSha,
  getPullRequest,
  getPullRequestBySha,
  getTag, hasCommit,
  Octokit
} from "./api-utils";

// TODO: rename to identify-reference

export function parsePullNumberFromReferenceValue(reference?: string) {
  const pullNumber = reference?.match(/^(?<number>\d+)\/merge/i)?.groups?.number;
  return pullNumber ? parseInt(pullNumber) : undefined;
}

export function parseRef(reference?: string): Reference {
  let type: ReferenceType = ReferenceType.unknown;
  const sanitizedReference = reference?.trim();
  if (!sanitizedReference) return {
    type: ReferenceType.unknown,
    value: ''
  };

  if (sanitizedReference.startsWith('refs/heads/')) {
    type = ReferenceType.branch;
  }
  if (sanitizedReference.startsWith('refs/tags/')) {
    type = ReferenceType.tag;
  }
  if (sanitizedReference.startsWith('refs/pull/')) {
    type = ReferenceType.pr;
  }

  const parsedReferenceValue =
    type === ReferenceType.unknown
      ? sanitizedReference
      : sanitizedReference.replace(/^refs\/(heads|tags|pull)\//gi, '').trim();

  const parsedReference = {
    value: parsedReferenceValue,
    type,
    ref: sanitizedReference === parsedReferenceValue ? undefined : sanitizedReference,
  } as Reference;

  if (parsedReference.type === ReferenceType.pr) {
    parsedReference.pullNumber = parsePullNumberFromReferenceValue(parsedReference.value);
    parsedReference.type = parsedReference.pullNumber ? ReferenceType.pr : ReferenceType.unknown;
  }

  if (parsedReference.type === ReferenceType.branch || parsedReference.type === ReferenceType.pr) {
    parsedReference.branch = parsedReferenceValue;
  }

  return parsedReference;
}

export async function identifyReference(octokit: Octokit, reference?: string | Reference, ifTagLookupSha = false): Promise<Reference> {
  if (!reference) throw new TypeError('Missing reference');
  let parsedReference = typeof reference === 'object'
    ? reference
    : parseRef(reference);

  if (!parsedReference.value) return parsedReference;

  if ([ReferenceType.pr, ReferenceType.branch].includes(parsedReference.type)) {
    return parsedReference;
  }

  if (parsedReference.type === ReferenceType.tag && !ifTagLookupSha) {
    return parsedReference;
  }

  // TODO: change all of these to core.debug because they will show up duplicate
  console.info(`Attempting to identify reference [${parsedReference.value}]...`);

  const tag = await getTag(octokit, parsedReference.value);
  if (tag) {
    parsedReference = parseRef(tag.ref);
    parsedReference.sha = tag.object.sha;

    console.info('Reference identified as tag!');
    return parsedReference;

    // TODO: add back if we need a branch
    // if (!ifTagLookupSha) return parsedReference;
    // parsedReference.sha = tag.object.sha;
  }

  // TODO: remove sha check - not needed
  const pullNumber = parsePullNumberFromReferenceValue(parsedReference.value);
  if (!parsedReference.sha && parsedReference.type === ReferenceType.branch && pullNumber) {
    const pullRequest = await getPullRequest(octokit, pullNumber);
    if (pullRequest) {
      parsedReference = parseRef(pullRequest.head.ref);
      parsedReference.pullNumber = pullRequest.number;
      parsedReference.sha = pullRequest.head.sha;

      console.info('Reference identified as PR branch!');
      return parsedReference;
    }
  }

  // TODO: remove sha check - not needed
  if (!parsedReference.sha) {
    console.info('Not identified as tag, attempting lookup as branch...');
    const branch = await getBranch(octokit, parsedReference.value);

    if (branch) {
      parsedReference = parseRef(branch.ref);
      parsedReference.sha = branch.object.sha;
      console.info('Reference identified as branch!');
      return parsedReference;
    }
  }

  if (!parsedReference.sha) {
    console.warn('Unable to identify reference!');
    parsedReference.type = ReferenceType.unknown;
    return parsedReference;
  }

  // TODO: verifying a sha perhaps is enough?
  if (!(await hasCommit(octokit, parsedReference.sha))) {
    console.warn('sha not found!');
    parsedReference.type = ReferenceType.unknown;
    return parsedReference;
  }

  parsedReference.type = ReferenceType.sha;
  console.info('Reference identified as a sha!')
  console.info('Attempting to find associated branch or PR...');

  const pullRequests = await getPullRequestBySha(octokit, parsedReference.sha) as PullRequest[] | undefined;

  // TODO: remove
  core.debug(`Pull requests based on sha: ${JSON.stringify(pullRequests, undefined, 2)}`);

  let pullRequest: PullRequest | undefined;
  if (pullRequests?.length === 1) {
    pullRequest = pullRequests[0];
  }

  const pullRequestsOpen = pullRequests?.filter(x => x.state.toLowerCase() === 'open');
  if (!pullRequest && pullRequestsOpen?.length === 1) {
    pullRequest = pullRequestsOpen[0];
  }

  // TODO: do we really need to convert it to a PR?  Should we keep it as a sha?
  if (pullRequest) {
    const prReference = parseRef(pullRequest.head.ref);
    parsedReference.branch = prReference.branch;
    parsedReference.pullNumber = pullRequest.number;

    console.info(`Associated PR #${pullRequest.number} [${pullRequest.title}] found for sha [${parsedReference.value}]!`);
    return parsedReference;
  }

  const branches = await getBranchesFromSha(octokit, parsedReference.sha);

  // TODO: perhaps this is not even needed.  Just assume its a sha? We don't really need to convert it to a branch.
  const branch = branches?.length === 1 ? await getBranch(octokit, branches[0].name) : undefined;

  if (branch) {
    const branchReference = parseRef(branch.ref);
    parsedReference.branch = branchReference.branch;

    console.info(`Associated branch [${branch.ref}] found for sha!`);
    return parsedReference;
  }

  // TODO: set all values to?  What about tag?
  // Add back if tag needs branch
  // if (parsedReference.type === ReferenceType.tag) {
  //   console.warn('Unable to find associated branch for tag!');
  //   return parsedReference;
  // }

  console.warn('Unable find associated branch or tag!');
  return parsedReference;
}
