import * as core from '@actions/core';
import { context } from '@actions/github';
import { RequestError } from '@octokit/types';
import { GitHub } from '@actions/github/lib/utils';
import { IContext } from './contexts';

// Only get commits that are less a certain timeframe
const COMMITS_FROM_MONTHS_BACK = 8;
const TOTAL_COMMIT_RESULTS = 100;

export type Octokit = InstanceType<typeof GitHub>;

export async function getTag(octokit: Octokit, tag: string) {
  if (!tag) throw new TypeError('Tag is empty');
  try {
    // https://octokit.github.io/rest.js/v18#git-get-ref
    // https://docs.github.com/en/rest/reference/git#get-a-reference
    const { data: foundTag } = await octokit.rest.git.getRef({
      ...context.repo,
      ref: `tags/${tag}`
    });

    return foundTag;
  } catch (e) {
    if ((e as RequestError).status === 404) {
      core.debug(`Tag not found [${tag}]`);
      return null;
    }
    throw new Error(`Retrieving ref by tag [${tag}] failed with the following error: ${e}`);
  }
}

export async function getBranch(octokit: Octokit, branch: string) {
  if (!branch) throw new TypeError('Branch is empty');
  try {
    const { data: foundBranch } = await octokit.rest.git.getRef({
      ...context.repo,
      ref: `heads/${branch}`
    });

    return foundBranch;
  } catch (e) {
    if ((e as RequestError).status === 404) {
      core.debug(`Branch not found [${branch}]`);
      return null;
    }
    throw new Error(`Retrieving ref by branch [${branch}] failed with the following error: ${e}`);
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

// https://docs.github.com/en/rest/commits/commits
export async function getCommitContexts(octokit: Octokit, reference: string): Promise<IContext[]> {
  if (!reference) throw new TypeError('Missing reference');
  const since = new Date();
  since.setMonth(-1 * COMMITS_FROM_MONTHS_BACK);

  try {
    // If need to pull more than 100, use pagination
    // https://github.com/octokit/octokit.js#pagination
    const { data: commits } = await octokit.rest.repos.listCommits({
      ...context.repo,
      sha: reference,
      since: since.toISOString(),
      per_page: TOTAL_COMMIT_RESULTS
    });

    console.info(`Found ${commits?.length ?? 0} commits in reference [${reference}]`);
    if (!commits) return [];

    core.debug(`Commit details: ${JSON.stringify(commits)}`);

    return commits.map<IContext>(({ commit }) => commit.message).reverse(); // Place newer commits as higher priority
    // TODO: order by commit date
  } catch (e) {
    if ((e as RequestError).status === 404) {
      core.debug(`No commits found with reference [${reference}]`);
      return [];
    }
    throw new Error(`Retrieving commits [${reference}] failed with the following error: ${e}`);
  }
}
