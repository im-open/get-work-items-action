import * as core from '@actions/core';
import { context } from '@actions/github';
import { RequestError } from '@octokit/types';
import { GitHub } from '@actions/github/lib/utils';
import { PullRequest } from '@octokit/webhooks-definitions/schema';
import { DEFAULT_BASE_REFERENCE, IContext, repoFullName } from './globals';
import { reduceCommits } from './utils';

// Only get commits that are less a certain timeframe
const COMMITS_FROM_MONTHS_BACK = 8;
const TOTAL_COMMIT_RESULTS = 100;

export type Octokit = InstanceType<typeof GitHub>;

export async function getTag(octokit: Octokit, tag: string) {
  return await getRef(octokit, `tags/${tag}`);
}

export async function getBranch(octokit: Octokit, branch: string) {
  return await getRef(octokit, `heads/${branch}`);
}

// https://octokit.github.io/rest.js/v18#git-get-ref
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

// https://docs.github.com/en/rest/commits/commits#list-commits
export async function getCommitContexts(
  octokit: Octokit,
  referenceValue: string,
  baseReferenceValue?: string
): Promise<IContext[]> {
  if (!referenceValue) throw new TypeError('Missing reference');

  const since = new Date();
  since.setMonth(-1 * COMMITS_FROM_MONTHS_BACK);

  let baseReference = baseReferenceValue;
  if (!baseReference) {
    try {
      baseReference = (await octokit.rest.repos.getLatestRelease(context.repo))?.data.tag_name;
    } catch (e) {
      if ((e as RequestError).status !== 404) {
        throw new Error(
          `Retrieving latest release from [${repoFullName}] failed with the following error: ${e}`
        );
      }
      console.warn(
        `No latest release found from [${repoFullName}]. Defaulting to '${DEFAULT_BASE_REFERENCE}' branch. If provide a different base reference if desired.`
      );
      baseReference = DEFAULT_BASE_REFERENCE;
    }
  }

  const basehead = `${baseReference}...${referenceValue}`;
  try {
    // If need to pull more than 100, use pagination
    // https://github.com/octokit/octokit.js#pagination
    // const { data: commits } = await octokit.rest.repos.listCommits({
    //   ...context.repo,
    //   sha: referenceValue,
    //   since: since.toISOString(),
    //   per_page: TOTAL_COMMIT_RESULTS
    // });

    const { commits } = (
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
      ...context.repo,
      pull_number: pullNumber,
      per_page: TOTAL_COMMIT_RESULTS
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
