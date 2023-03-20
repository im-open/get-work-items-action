import * as core from '@actions/core';
import { ENV_VAR_WORK_ITEM_NAME, isPullRequest, PossibleError } from './globals';
import identifyWorkItemsInAllContexts from './identify';
import { getAllContexts } from './contexts';
import { context } from '@actions/github';

// Global inputs
// ------------
// Context specific inputs initialized in contexts.ts

const token = core.getInput('github-token');
if (token) core.setSecret(token);

const contextInput = core.getInput('context');
const referenceInput = core.getInput('reference');
const fallBackToWorkflowContext = core.getBooleanInput('fallback-to-workflow-context');

const patternsInput = core.getMultilineInput('patterns', { trimWhitespace: true });
const resolverPrefixInputs = core.getMultilineInput('resolve-prefixes', { trimWhitespace: true });
const filterByResolvedKeyword = core.getBooleanInput('only-resolved');
const listDelimiter = core.getInput('list-delimiter');

const canOverrideConstraints = core.getBooleanInput('override-constraints');
const failOnError = core.getBooleanInput('fail-on-error');
const failOnMissing = core.getBooleanInput('fail-on-missing');

const overrideMissingWorkItemLabelInputs = core
  .getMultilineInput('fail-on-missing-except-for-labels', { trimWhitespace: true })
  .map(label => label.toLowerCase());

// const onlyResolvedWorkItems = core.getBooleanInput('only-resolved');
const createEnvVariable = core.getBooleanInput('create-env-variable');

// ------------

function getPullRequestOverrideLabels() {
  const pullRequestLabels =
    (context.payload?.pull_request?.labels as Record<string, string>[])?.map(({ name }) => name) ??
    [];

  return pullRequestLabels.filter(label => overrideMissingWorkItemLabelInputs.includes(label));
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
      'Cannot search for work items in both a reference [release, tag, branch or sha] and a Pull Request!'
    );
    return;
  }

  const patterns = patternsInput.filter(pattern => pattern?.trim());
  if (!patterns.length) {
    core.setFailed('Missing pattern to match work items against');
    return;
  }

  const resolverPrefixes = filterByResolvedKeyword
    ? resolverPrefixInputs.filter(prefix => prefix?.trim())
    : [];

  if (filterByResolvedKeyword && !resolverPrefixes.length) {
    core.setFailed("No keywords specified in the input 'resolve-prefixes'");
    return;
  }

  const reference = referenceInput || (fallBackToWorkflowContext ? context.ref : undefined);
  const contexts = [
    ...[contextInput],
    ...(await getAllContexts(reference, canOverrideConstraints, token))
  ].filter(Boolean);

  if (!contexts.length) {
    throw new PossibleError('No contexts in which to search for work items!');
  }

  core.debug(
    `Context details: \n${contexts
      .map(context => (typeof context === 'string' ? context : context.value))
      .join('\n--------------\n')}\n------- end --------`
  );
  console.info(`Find work items by patterns:\n${patterns.join('\n')}\n`);

  if (resolverPrefixes.length) {
    console.info(`Using keyword prefixes to indicate resolution [${resolverPrefixes.join(', ')}]`);
  }

  const workItems = identifyWorkItemsInAllContexts(contexts, patterns, resolverPrefixes);

  const pullRequestOverrideLabels = getPullRequestOverrideLabels();
  const hasOverrideMissingLabels = pullRequestOverrideLabels.length > 0;

  if (!workItems.length && failOnMissing && hasOverrideMissingLabels) {
    console.info(
      `Override labels identified [${pullRequestOverrideLabels.join(
        ', '
      )}]. Will not fail on missing work items...`
    );
  }

  if (!workItems.length && failOnMissing && !hasOverrideMissingLabels) {
    core.warning(
      `No override labels identified. Disable 'fail-on-missing' input or include on the PR an override label [${overrideMissingWorkItemLabelInputs.join(
        ', '
      )}]`
    );
  }

  if (!workItems.length) {
    const message = 'No work items found in context!';
    failOnMissing && !hasOverrideMissingLabels ? core.setFailed(message) : console.info(message);
    return;
  }

  const primaryWorkItem = workItems[0];
  core.setOutput('primary', primaryWorkItem);
  core.info(`Set output var: primary = ${primaryWorkItem}`);

  const result = listDelimiter ? workItems.join(listDelimiter) : workItems;

  core.setOutput('result', result);
  core.info(`Set output var: result = ${Array.isArray(result) ? result.join(', ') : result}`);

  if (createEnvVariable) {
    core.exportVariable(ENV_VAR_WORK_ITEM_NAME, primaryWorkItem);
    core.info(`Set env var: ${ENV_VAR_WORK_ITEM_NAME} = ${primaryWorkItem}`);
  }
}

run().catch((error: Error) => {
  if (error instanceof PossibleError && !failOnError) {
    console.error(error.message);
    return;
  }
  core.setFailed(error.message);
});
