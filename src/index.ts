import * as core from '@actions/core';
import { context, getOctokit } from '@actions/github';
import { getContextsFromPullRequest, getContextsFromReference } from './contexts';
import processWorkItems, { WORK_ITEM_PATTERN } from './process';
import { PullRequestEvent } from '@octokit/webhooks-definitions/schema';

const ENV_VAR_WORK_ITEM_NAME = 'PRIMARY_WORK_ITEM';

const token = core.getInput('github-token');
if (token) core.setSecret(token);

const contextInput = core.getInput('context');
const patternsInput = core.getMultilineInput('pattern', { trimWhitespace: true });
const listDelimiter = core.getInput('list-delimiter');
const referenceInput = core.getInput('reference');

const createEnvVariable = core.getBooleanInput('create-env-variable');
const isResultDelimitedList = core.getBooleanInput('to-delimited-list');
const includeCommits = core.getBooleanInput('include-commits');

const isPullRequest = context.eventName === 'pull_request';

async function run() {
  if ((!token || !referenceInput) && !contextInput && !isPullRequest) {
    core.setFailed(
      'GitHub token and reference [release, tag, branch or sha] is required when parsing work items not from a PR'
    );
    return;
  }

  if (isPullRequest && referenceInput) {
    core.setFailed(
      'Cannot search for work items in both a reference [release, tag, branch or sha] and a Pull Request'
    );
    return;
  }

  if (!token && includeCommits) {
    core.setFailed(
      'GitHub token is required when attempting to search for work items within commits'
    );
    return;
  }

  const patterns = patternsInput.length
    ? patternsInput.map(pattern => new RegExp(pattern, 'gi'))
    : [new RegExp(WORK_ITEM_PATTERN, 'g')];

  core.info(`Using patterns [${patterns.join(', ')}] to find work items`);

  let octokit;
  if (token) octokit = getOctokit(token);

  const unfilteredContexts = [[contextInput]];
  if (isPullRequest) {
    const { pull_request } = context.payload as PullRequestEvent;
    unfilteredContexts.push(
      await getContextsFromPullRequest(pull_request, octokit, { includeCommits })
    );
  }

  const reference = referenceInput || context.ref;
  if (octokit) {
    unfilteredContexts.push(await getContextsFromReference(reference, octokit, { includeCommits }));
  }

  const contexts = unfilteredContexts.flat().filter(Boolean);
  if (!contexts.length) {
    core.setFailed('No contexts to search for work items');
    return;
  }

  core.debug(`Context details: \n${contexts.join('\n')}`);
  const workItems = processWorkItems(contexts, patterns);

  if (!workItems.length) {
    core.warning(`No work items found in context using patterns [${patterns.join(', ')}]`);
    return;
  }

  const primaryWorkItem = workItems[0];
  core.setOutput('primary', primaryWorkItem);
  core.info(`Set output var: primary = ${primaryWorkItem}`);

  const result = isResultDelimitedList ? workItems.join(listDelimiter) : JSON.stringify(workItems);

  core.setOutput('result', result);
  core.info(`Set output var: result = ${result}`);

  if (createEnvVariable) {
    core.exportVariable(ENV_VAR_WORK_ITEM_NAME, primaryWorkItem);
    core.info(`Set env var: ${ENV_VAR_WORK_ITEM_NAME} = ${primaryWorkItem}`);
  }
}

run().catch((error: Error) => {
  core.setFailed(error.message);
});
