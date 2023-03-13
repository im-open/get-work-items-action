import * as core from '@actions/core';
import { context } from '@actions/github';
import { RequestError } from '@octokit/types';
import { GitHub } from '@actions/github/lib/utils';
import { PullRequest } from '@octokit/webhooks-definitions/schema';
import { IContext, REFS_TAGS, repoFullName } from './globals';
import GitReference from './Reference';

export type Octokit = InstanceType<typeof GitHub>;
export interface ICommit {
  message: IContext;
  sha: string;
}

export interface IRelease {
  body: IContext;
  name: IContext;
  isDraft: boolean;
  isPreRelease: boolean;
}

export async function getTagReference(octokit: Octokit, tag: string): Promise<GitReference | null> {
  const result = await getRef(octokit, `tags/${tag}`);
  return result ? GitReference.Tag(result.ref).validate(result.object.sha) : null;
}

export async function getBranchReference(
  octokit: Octokit,
  branch: string
): Promise<GitReference | null> {
  const result = await getRef(octokit, `heads/${branch}`);
  return result ? GitReference.Branch(result.ref).validate(result.object.sha) : null;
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
export async function getRelease(
  octokit: Octokit,
  reference: GitReference
): Promise<IRelease | null> {
  if (!reference?.short) throw new TypeError('Tag is empty');
  try {
    const { data: release } = await octokit.rest.repos.getReleaseByTag({
      ...context.repo,
      tag: reference.short
    });

    return {
      name: release.name,
      body: release.body,
      isDraft: release.draft,
      isPreRelease: release.prerelease
    } as IRelease;
  } catch (e) {
    if ((e as RequestError).status === 404) {
      core.debug(`Release not found with tag [${reference.value}]`);
      return null;
    }
    throw new Error(
      `Retrieving release by tag [${reference.value}] failed with the following error: ${e}`
    );
  }
}

// https://docs.github.com/en/rest/releases/releases#get-the-latest-release
export async function getLatestReleaseReference(octokit: Octokit): Promise<GitReference | null> {
  try {
    const { data: release } = await octokit.rest.repos.getLatestRelease(context.repo);
    return GitReference.Tag(`${REFS_TAGS}${release.tag_name}`);
  } catch (e) {
    if ((e as RequestError).status === 404) {
      core.debug(`No latest release found from [${repoFullName}]`);
      return null;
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
export async function getPullRequestFromSha(
  octokit: Octokit,
  reference: GitReference
): Promise<PullRequest | null> {
  if (!reference?.sha) throw new TypeError('sha is empty');
  try {
    const { data } = await octokit.rest.repos.listPullRequestsAssociatedWithCommit({
      ...context.repo,
      commit_sha: reference.sha
    });

    core.debug(
      `Pull requests found by sha [${reference.sha}]: ${JSON.stringify(data, undefined, 2)}`
    );

    if (data.length === 1) {
      return data[0] as PullRequest;
    }

    const pullRequestsOpen = data.filter(x => x.state.toLowerCase() === 'open');
    if (pullRequestsOpen?.length > 1) {
      core.warning(`Multiple PRs found by sha [${reference.sha}]. Unable to identify commits`);
      return null;
    }

    return pullRequestsOpen[0] as PullRequest;
  } catch (e) {
    if ((e as RequestError).status === 404) {
      core.debug(`Pull Requests not found using sha [${reference.sha}]`);
      return null;
    }
    throw new Error(
      `Retrieving pull requests using sha [${reference.sha}] failed with the following error: ${e}`
    );
  }
}

// https://docs.github.com/en/rest/pulls/pulls#list-pull-requests
// export async function getLatestMergedPR(
//   octokit: Octokit,
//   baseBranch: string
// ): Promise<PullRequest | null> {
//   if (!baseBranch.trim()) throw new TypeError('Missing base branch');
//   try {
//     const iterator = octokit.paginate.iterator(octokit.rest.pulls.list, {
//       ...context.repo,
//       state: 'closed',
//       base: baseBranch,
//       per_page: 5
//     });
//
//     for await (const { data } of iterator) {
//       for (const pullRequest of data) {
//         if (pullRequest.merged_at) return pullRequest as PullRequest;
//       }
//     }
//
//     return null;
//   } catch (e) {
//     throw new Error(
//       `Retrieving merged pull requests for branch [${baseBranch}] failed with the following error: ${e}`
//     );
//   }
// }

// https://octokit.github.io/rest.js/#git-get-commit
export async function hasCommit(octokit: Octokit, sha: string): Promise<boolean> {
  if (!sha) throw new TypeError('Missing sha');
  try {
    const { data: found } = await octokit.rest.git.getCommit({
      ...context.repo,
      commit_sha: sha
    });
    return !!found;
  } catch (e) {
    if ((e as RequestError).status === 404) {
      core.debug(`Commit not found with sha [${sha}]`);
      return false;
    }
    throw new Error(`Retrieving sha [${sha}] failed with the following error: ${e}`);
  }
}

// https://docs.github.com/en/rest/pulls/pulls#list-commits-on-a-pull-request
export async function getPRCommits(octokit: Octokit, pullNumber: number): Promise<ICommit[]> {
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

    return commits.map(({ commit, sha }) => ({ message: commit.message, sha }));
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

// https://docs.github.com/en/rest/commits/commits#compare-two-commits
export async function getCommits(
  octokit: Octokit,
  headLog: string,
  baseLog: string
): Promise<ICommit[]> {
  if (!headLog) throw new TypeError('Missing head log');
  if (!baseLog) throw new TypeError('Missing base log');

  const basehead = `${baseLog}...${headLog}`;
  try {
    const {
      commits
    } = // TODO: pagination
      (
        await octokit.rest.repos.compareCommitsWithBasehead({
          ...context.repo,
          basehead,
          per_page: 30
        })
      ).data;

    return commits.map(({ commit, sha }) => ({ message: commit.message, sha }));
  } catch (e) {
    if ((e as RequestError).status === 404) {
      console.warn(`No commits found with basehead [${basehead}]`);
      return [];
    }
    throw new Error(`Retrieving commits [${basehead}] failed with the following error: ${e}`);
  }
}
