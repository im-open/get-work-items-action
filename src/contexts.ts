import * as github from '@actions/github';
import { PullRequestEvent } from '@octokit/webhooks-definitions/schema';

export type IContext = string;

export async function getContextsFromPullRequest(
  token: string,
  { includeCommits = false } = {}
): Promise<Array<IContext>> {
  const payload = github.context.payload as PullRequestEvent;
  const { title, body } = payload.pull_request;

  // Order is important. Title is top priority
  const contexts = [title, body] as Array<IContext>;

  if (!includeCommits || !token) return contexts;

  const octokit = github.getOctokit(token);
  const { number: pull_number } = payload.pull_request;
  const { owner, repo } = github.context.repo;

  // https://octokit.github.io/rest.js/v18#pulls
  // https://docs.github.com/en/rest/reference/commits#list-commits
  const { data: commits } = await octokit.rest.pulls.listCommits({
    owner,
    repo,
    pull_number
  });

  // Keep title and body at the beginning of the array
  return contexts.concat(
    commits
      // TODO: order by commit date
      .reverse() // Place newer commits as higher priority
      .filter(({ commit }) => commit)
      .map(({ commit }) => commit.message)
  );
}

export async function getContextsFromRelease(
  token: string,
  tag: string,
  { includeCommits = false } = {}
): Promise<Array<IContext>> {
  if (!token) return [];
  const octokit = github.getOctokit(token);
  const { owner, repo } = github.context.repo;

  // TODO: check the response 404
  // If release not found, then skip investigating release body
  // If tag doesn't existing, attempt to get branch
  // If branch does not exist, attempt to get by sha
  // If not by sha, then throw failed error

  // https://docs.github.com/en/rest/reference/releases#get-a-release-by-tag-name
  const { data: release } = await octokit.rest.repos.getReleaseByTag({
    owner,
    repo,
    tag
  });

  if (!release) {
    throw new TypeError('Release tag does not exist');
  }

  const contexts = [release.body] as Array<IContext>;

  if (!includeCommits) return contexts;

  // https://octokit.github.io/rest.js/v18#git-get-ref
  // https://docs.github.com/en/rest/reference/git#get-a-reference
  const { sha } = (
    await octokit.rest.git.getRef({
      owner,
      repo,
      ref: `tags/${tag}`
    })
  ).data.object;

  const { data: commits } = await octokit.rest.repos.listCommits({
    owner,
    repo,
    sha
  });

  // Keep body at the beginning of the array
  return contexts.concat(
    commits
      // TODO: order by commit date
      .reverse() // Place newer commits as higher priority
      .filter(({ commit }) => commit)
      .map(({ commit }) => commit.message)
  );
}
