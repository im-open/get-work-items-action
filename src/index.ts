// https://www.npmjs.com/package/@actions/core
import * as core from '@actions/core';
import getContextsFromPullRequest, { IContext } from './contexts';
import processWorkItems, { WORK_ITEM_PATTERN } from './process';

const ENV_VAR_WORK_ITEM_NAME = 'PRIMARY_WORK_ITEM';

const token = core.getInput('github-token');
const contextInput = core.getInput('context');
const patternInput = core.getInput('pattern');
const listDelimiter = core.getInput('list-delimiter');
const createEnvVariable = core.getBooleanInput('create-env-variable');
const isResultDelimitedList = core.getBooleanInput('to-delimited-list');
const includeCommits = core.getBooleanInput('include-commits');

if (!contextInput && !token) core.setFailed('GitHub token is required when context is empty');

async function run() {
  try {
    if (!patternInput?.trim()) throw new TypeError('pattern cannot be empty');

    const pattern = new RegExp(
      // patternInput.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') || // $& means the whole
      WORK_ITEM_PATTERN,
      'g'
    );

    console.log(pattern);
    console.log(contextInput);

    // Contexts is ordered by highest priority
    const contexts = contextInput
      ? [contextInput as IContext]
      : await getContextsFromPullRequest(token, { includeCommits });

    const workItems = processWorkItems(contexts, pattern);

    if (!workItems.length) {
      core.warning('No work items found in context');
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
