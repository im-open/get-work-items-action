import * as core from '@actions/core';
import {context, getOctokit} from '@actions/github';
import {PullRequestEvent} from '@octokit/webhooks-definitions/schema';
import {
  DEFAULT_WORK_ITEM_PATTERN,
  ENV_VAR_WORK_ITEM_NAME
} from './globals';
import {getContextsFromPullRequest, getContextsFromReference} from './contexts';
import processWorkItems from './process';

const token = core.getInput('github-token');
if (token) core.setSecret(token);

const contextInput = core.getInput('context');
const patternsInput = core.getMultilineInput('pattern', { trimWhitespace: true });
const listDelimiter = core.getInput('list-delimiter');
const referenceInput = core.getInput('reference');
const baseReferenceInput = core.getInput('baseReference');
const defaultBranchInput = core.getInput('default-branch');

// TODO: don't fail on missing if PR has certain labels

const canOverrideConstraints = core.getBooleanInput('override-constraints');
const failOnError = core.getBooleanInput('fail-on-error');
const failOnMissing = core.getBooleanInput('fail-on-missing');

const fallBackToWorkflowContext = core.getBooleanInput('fallback-to-workflow-context');
const fallbackToBaseReference = core.getInput('fallback-base-reference');
const fallbackReferenceToLatestIfDefault = core.getInput('fallback-reference-if-default');

// const onlyResolvedWorkItems = core.getBooleanInput('only-resolved');
const createEnvVariable = core.getBooleanInput('create-env-variable');
const isResultDelimitedList = core.getBooleanInput('to-delimited-list');
const includeCommits = core.getBooleanInput('include-commits');

const isPullRequest = context.eventName === 'pull_request';

function handleError(message: string) {
  if (!failOnError) {
    core.warning(message);
    return;
  }
  core.setFailed(message);
}

function handleMissing(message: string) {
  if (!failOnMissing) {
    core.info(message);
    return;
  }
  core.setFailed(message);
}

async function run() {
  if ((!token || !referenceInput) && !contextInput && !isPullRequest) {
    core.setFailed(
      'GitHub token and reference [release, tag, branch or sha] is required when parsing work items not from a PR'
    );
    return;
  }

  if (!canOverrideConstraints && isPullRequest && referenceInput) {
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

  const octokit = token ? getOctokit(token) : undefined;

  const patterns = patternsInput.length
    ? patternsInput.map(pattern => new RegExp(pattern, 'gi'))
    : [DEFAULT_WORK_ITEM_PATTERN];
  console.info(`Using patterns [${patterns.join(', ')}] to find work items`);

  const unfilteredContexts = [[contextInput]];
  if (isPullRequest && !referenceInput) {
    const { pull_request } = context.payload as PullRequestEvent;
    unfilteredContexts.push(
      await getContextsFromPullRequest(pull_request, octokit, includeCommits)
    );
  }

  const baseReferenceValue = baseReferenceInput || defaultBranchInput;

  // TODO: if base is main, get latest release or latest merge sha if no release exist on repo


  if ((!isPullRequest || canOverrideConstraints) && octokit) {
    unfilteredContexts.push(await getContextsFromReference(referenceInput || context.ref, octokit, {
      includeCommits,
      baseReferenceValue
    }));
  }

  const contexts = unfilteredContexts.flat().filter(Boolean);
  if (!contexts.length) {
    handleError('No contexts to search for work items');
    return;
  }

  core.debug(`Context details: \n${contexts.join('\n--------------\n')}\n------- end --------`);
  const workItems = processWorkItems(contexts, patterns);

  if (!workItems.length) {
    handleMissing(`No work items found in context using patterns [${patterns.join(', ')}]`);
    return;
  }

  // const resolvedWorkItems = [];

  const primaryWorkItem = workItems[0];
  core.setOutput('primary', primaryWorkItem);
  core.info(`Set output var: primary = ${primaryWorkItem}`);

  // const result = isResultDelimitedList ? workItems.join(listDelimiter) : JSON.stringify(workItems);
  const result = isResultDelimitedList ? workItems.join(listDelimiter) : workItems;

  core.setOutput('result', result);
  core.info(`Set output var: result = ${result}`);

  if (createEnvVariable) {
    core.exportVariable(ENV_VAR_WORK_ITEM_NAME, primaryWorkItem);
    core.info(`Set env var: ${ENV_VAR_WORK_ITEM_NAME} = ${primaryWorkItem}`);
  }

  // TODO: output resolved base
}

run().catch((error: Error) => {
  core.setFailed(error.message);
});
