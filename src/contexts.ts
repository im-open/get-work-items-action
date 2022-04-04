import * as github from '@actions/github';
import * as core from '@actions/core';
import { PullRequestEvent } from '@octokit/webhooks-definitions/schema';

export type IContext = string;

export default async function getContextsFromPullRequest(
  token: string,
  { includeCommits = false } = {}
): Promise<Array<IContext>> {
  if (github.context.eventName !== 'pull_request') {
    core.info('This event was not triggered by a pull_request. PR context will not be retrieved.');
    return [];
  }

  const payload = github.context.payload as PullRequestEvent;
  const { title, body } = payload.pull_request;

  // Order is important. Title is top priority
  const contexts = [title, body];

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
