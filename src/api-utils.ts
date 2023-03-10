import * as core from '@actions/core';
import { context } from '@actions/github';
import { RequestError } from '@octokit/types';
import { GitHub } from '@actions/github/lib/utils';
import { PullRequest } from '@octokit/webhooks-definitions/schema';
import {DEFAULT_BASE_REFERENCE, IContext, repoFullName} from './globals';
import { reduceCommits } from './utils';

export type Octokit = InstanceType<typeof GitHub>;

export async function getTag(octokit: Octokit, tag: string) {
  return await getRef(octokit, `tags/${tag}`);
}

export async function getBranch(octokit: Octokit, branch: string) {
  return await getRef(octokit, `heads/${branch}`);
}

// https://octokit.github.io/rest.js/#git-get-ref
// https://docs.github.com/en/rest/reference/git#get-a-reference
export async function getRef(octokit: Octokit, ref: string) {
  if (!ref) throw new TypeError('Reference is empty');
  try {
    const { data: foundRef } = await octokit.rest.git.getRef({
      ...context.repo,
      ref
    });

    return foundRef;
  } catch (e) {
    if ((e as RequestError).status === 404) {
      core.debug(`Reference not found [${ref}]`);
      return null;
    }
    throw new Error(`Retrieving reference [${ref}] failed with the following error: ${e}`);
  }
}

// https://docs.github.com/en/rest/reference/releases#get-a-release-by-tag-name
export async function getRelease(octokit: Octokit, tag: string) {
  if (!tag) throw new TypeError('Tag is empty');
  try {
    const { data: release } = await octokit.rest.repos.getReleaseByTag({
      ...context.repo,
      tag
    });

    return release;
  } catch (e) {
    if ((e as RequestError).status === 404) {
      core.debug(`Release not found [${tag}]`);
      return null;
    }
    throw new Error(`Retrieving release by tag [${tag}] failed with the following error: ${e}`);
  }
}

// https://docs.github.com/en/rest/releases/releases#get-the-latest-release
export async function getLatestRelease(octokit: Octokit) {
  try {
    const { data: release } = await octokit.rest.repos.getLatestRelease(context.repo);
    return release;
  } catch (e) {
    if ((e as RequestError).status === 404) {
      core.debug(
        `No latest release found from [${repoFullName}]. Defaulting to '${DEFAULT_BASE_REFERENCE}' branch. Provide a different base reference if desired.`
      );

    }
    throw new Error(
      `Retrieving latest release from [${repoFullName}] failed with the following error: ${e}`
    );
  }
}

// https://docs.github.com/en/rest/pulls/pulls#get-a-pull-request
export async function getPullRequest(
  octokit: Octokit,
  pullNumber: number
): Promise<PullRequest | null> {
  if (!pullNumber) throw new TypeError('Missing pull number');
  try {
    const { data: foundPR } = await octokit.rest.pulls.get({
      ...context.repo,
      pull_number: pullNumber
    });

    return foundPR as PullRequest;
  } catch (e) {
    if ((e as RequestError).status === 404) {
      core.debug(`PR not found [${pullNumber}]`);
      return null;
    }
    throw new Error(
      `Retrieving PR by number [${pullNumber}] failed with the following error: ${e}`
    );
  }
}

// https://docs.github.com/en/rest/commits/commits#list-pull-requests-associated-with-a-commit
export async function getPullRequestBySha(octokit: Octokit, sha: string) {
  if (!sha) throw new TypeError('sha is empty');
  try {
    const { data: pullRequests } = await octokit.rest.repos.listPullRequestsAssociatedWithCommit({
      ...context.repo,
      commit_sha: sha,
    });

    return pullRequests;
  } catch (e) {
    if ((e as RequestError).status === 404) {
      core.debug(`Pull Requests not found from sha [${sha}]`);
      return null;
    }
    throw new Error(`Retrieving pull requests by sha [${sha}] failed with the following error: ${e}`);
  }
}

// https://docs.github.com/en/rest/pulls/pulls#list-pull-requests
export async function getLatestMergedPR(
  octokit: Octokit,
  baseBranch: string
): Promise<PullRequest | null> {
  if (!baseBranch) throw new TypeError('Missing base branch');
  try {
    const iterator = octokit.paginate.iterator(octokit.rest.pulls.list, {
      ...context.repo,
      state: 'closed',
      base: baseBranch,
      per_page: 5
    });

    for await (const { data } of iterator) {
      for (const pullRequest of data) {
        if (pullRequest.merged_at) return pullRequest as PullRequest;
      }
    }

    return null;
  } catch (e) {
    throw new Error(
      `Retrieving merged pull requests for branch [${baseBranch}] failed with the following error: ${e}`
    );
  }
}

// https://docs.github.com/en/rest/commits/commits#list-branches-for-head-commit
export async function getBranchesFromSha(octokit: Octokit, sha: string) {
  if (!sha) throw new TypeError('sha is empty');
  try {
    const { data: pullRequests } = await octokit.rest.repos.listBranchesForHeadCommit({
      ...context.repo,
      commit_sha: sha,
    });

    return pullRequests;
  } catch (e) {
    if ((e as RequestError).status === 404) {
      core.debug(`Pull Requests not found from sha [${sha}]`);
      return null;
    }
    throw new Error(`Retrieving pull requests by sha [${sha}] failed with the following error: ${e}`);
  }
}

// https://docs.github.com/en/rest/commits/commits#list-commits
export async function hasCommit(
  octokit: Octokit,
  sha: string
): Promise<boolean> {
  if (!sha) throw new TypeError('Missing sha');
  try {
    const { data: found } = await octokit.rest.repos.listCommits({
      ...context.repo,
      sha: sha,
      per_page: 1
    });
    return !!found;
  } catch (e) {
    if ((e as RequestError).status === 404) return false;
    throw new Error(`Retrieving sha [${sha}] failed with the following error: ${e}`);
  }
}

// https://docs.github.com/en/rest/commits/commits#compare-two-commits
export async function getCommitContexts(
  octokit: Octokit,
  headLog: string,
  baseLog: string
): Promise<IContext[]> {
  if (!headLog) throw new TypeError('Missing head log');
  if (!baseLog) throw new TypeError('Missing base log');

  const basehead = `${baseLog}...${headLog}`;
  try {
    const { commits } = (
      // TODO: pagination
      await octokit.rest.repos.compareCommitsWithBasehead({
        ...context.repo,
        basehead,
        per_page: 30
      })
    ).data;

    console.info(
      `Found ${commits?.length ?? 0} commits in basehead [${basehead}]\n${commits
        .map(x => x.sha)
        .join(', ')}`
    );
    if (!commits) return [];

    return reduceCommits(commits.map<IContext>(({ commit }) => commit.message));
  } catch (e) {
    if ((e as RequestError).status === 404) {
      console.warn(`No commits found with basehead [${basehead}]`);
      return [];
    }
    throw new Error(`Retrieving commits [${basehead}] failed with the following error: ${e}`);
  }
}

// https://docs.github.com/en/rest/pulls/pulls#list-commits-on-a-pull-request
export async function getPRCommitContexts(
  octokit: Octokit,
  pullNumber: number
): Promise<IContext[]> {
  if (!pullNumber) throw new TypeError('Missing pull number');

  try {
    // If need to pull more than 100, use pagination
    // https://github.com/octokit/octokit.js#pagination
    const { data: commits } = await octokit.rest.pulls.listCommits({
      // TODO: pagination
      ...context.repo,
      pull_number: pullNumber,
      per_page: 100
    });

    console.info(
      `Found ${commits?.length ?? 0} commits in PR #${pullNumber}\n${commits
        .map(x => x.sha)
        .join(', ')}`
    );
    if (!commits) return [];

    return reduceCommits(commits.map<IContext>(({ commit }) => commit.message));
  } catch (e) {
    if ((e as RequestError).status === 404) {
      core.debug(`No commits found within PR [${pullNumber}]`);
      return [];
    }
    throw new Error(
      `Retrieving commits from PR [${pullNumber}] failed with the following error: ${e}`
    );
  }
}
