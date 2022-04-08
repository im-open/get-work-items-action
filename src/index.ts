// https://www.npmjs.com/package/@actions/core
import * as core from '@actions/core';
import * as github from '@actions/github';
import { getContextsFromRelease, getContextsFromPullRequest, IContext } from './contexts';
import processWorkItems, { WORK_ITEM_PATTERN } from './process';

const ENV_VAR_WORK_ITEM_NAME = 'PRIMARY_WORK_ITEM';

const token = core.getInput('github-token');
core.setSecret(token);

const contextInput = core.getInput('context');
const patternInput = core.getInput('pattern');
const listDelimiter = core.getInput('list-delimiter');
const releaseTag = core.getInput('release-tag');

const createEnvVariable = core.getBooleanInput('create-env-variable');
const isResultDelimitedList = core.getBooleanInput('to-delimited-list');
const includeCommits = core.getBooleanInput('include-commits');

async function run() {
  try {
    if (!patternInput?.trim()) throw new TypeError('pattern cannot be empty');
    if (!contextInput && github.context.eventName !== 'pull_request' && (!token || !releaseTag))
      throw new TypeError('GitHub token and tag is required when parsing work items from release');

    if (!contextInput && !token && includeCommits)
      throw new TypeError(
        'GitHub token is required when context is empty and include commits from PR'
      );

    const pattern = new RegExp(patternInput || WORK_ITEM_PATTERN, 'g');

    // Contexts is ordered by highest priority
    const contexts = contextInput
      ? [contextInput as IContext]
      : github.context.eventName === 'pull_request'
      ? await getContextsFromPullRequest(token, { includeCommits })
      : await getContextsFromRelease(token, releaseTag, { includeCommits });

    const workItems = processWorkItems(contexts, pattern);

    if (!workItems.length) {
      core.warning(`No work items found in context with pattern [${pattern}]`);
      return;
    }

    const primaryWorkItem = workItems[0];
    core.setOutput('primary', primaryWorkItem);
    core.info(`Set output var: primary = ${primaryWorkItem}`);

    const result = isResultDelimitedList
      ? workItems.join(listDelimiter)
      : JSON.stringify(workItems);

    core.setOutput('result', result);
    core.info(`Set output var: result = ${result}`);

    if (createEnvVariable) {
      core.exportVariable(ENV_VAR_WORK_ITEM_NAME, primaryWorkItem);
      core.info(`Set env var: ${ENV_VAR_WORK_ITEM_NAME} = ${primaryWorkItem}`);
    }
  } catch (error) {
    core.setFailed(error.message);
    throw error;
  }
}

run();
