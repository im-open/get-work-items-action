import * as core from '@actions/core';
import * as github from '@actions/github';
import { isPullRequest, PossibleError } from './globals';
import identifyWorkItemsInAllContexts from './identify';
import { getAllContexts } from './contexts';

// Global inputs
// ------------
// Context specific inputs initialized in contexts.ts

const token = core.getInput('github-token');
if (token) core.setSecret(token);

const contextInput = core.getInput('context');
const referenceInput = core.getInput('reference');
const fallBackToWorkflowContext =
  core.getBooleanInput('fallback-to-workflow-context') && !isPullRequest;

const patternsInput = core.getMultilineInput('patterns', { trimWhitespace: true, required: true });
const resolverPrefixInputs = core.getMultilineInput('resolve-prefixes', { trimWhitespace: true });
const filterByResolvedKeyword = core.getBooleanInput('only-resolved');
const listDelimiter = core.getInput('list-delimiter', { trimWhitespace: false, required: true });
const targetUrlPattern = core.getInput('target-url-pattern');

const createNotice = core.getBooleanInput('create-notice');
const createSummary = core.getBooleanInput('create-summary');
const createWarnings = core.getBooleanInput('create-warnings');
const failOnError = core.getBooleanInput('fail-on-error');
const failOnMissing = core.getBooleanInput('fail-on-missing');

const overrideMissingWorkItemLabelInputs = core
  .getMultilineInput('fail-on-missing-except-for-labels', { trimWhitespace: true })
  .map(label => label.toLowerCase());

const createEnvVariable = core.getBooleanInput('create-env-variables');

// ------------

function getPullRequestOverrideLabels() {
  const pullRequestLabels =
    (github.context.payload?.pull_request?.labels as Record<string, string>[])?.map(
      ({ name }) => name
    ) ?? [];

  return pullRequestLabels.filter(label => overrideMissingWorkItemLabelInputs.includes(label));
}

function wrapWithMarkdownLink(value: string): string {
  return `[${value}](${targetUrlPattern.replace('{item}', value)})`;
}

let workItemsFound = false;
let workItemsCount = 0;
async function run() {
  const reference = referenceInput || (fallBackToWorkflowContext ? github.context.ref : undefined);
  if ((!token || !reference) && !contextInput && !isPullRequest) {
    core.setFailed(
      "GitHub token and reference [release, tag, branch or sha] is required when parsing work items not from a PR or when 'fallback-to-workflow-context' is disabled"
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

  const contexts = [...[contextInput], ...(await getAllContexts(reference, token))].filter(Boolean);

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
  workItemsFound = workItems.length > 0;
  workItemsCount = workItems.length;

  const pullRequestOverrideLabels = getPullRequestOverrideLabels();
  const hasOverrideMissingLabels = pullRequestOverrideLabels.length > 0;

  if (!workItemsFound && failOnMissing && hasOverrideMissingLabels) {
    console.info(
      `Override labels identified [${pullRequestOverrideLabels.join(
        ', '
      )}]. Will not fail on missing work items...`
    );
  }

  if (!workItemsFound && failOnMissing && !hasOverrideMissingLabels) {
    console.warn(
      `No override labels identified. Disable 'fail-on-missing' input or include on the PR an override label [${overrideMissingWorkItemLabelInputs.join(
        ', '
      )}]`
    );
  }

  if (!workItemsFound) {
    const message = 'No work items found in context!';
    if (failOnMissing && !hasOverrideMissingLabels) {
      core.setFailed(message);
    } else if (createWarnings) {
      core.warning(message);
    }
    return;
  }

  if (createNotice) core.notice(`Identified work items: ${workItems.join(', ')}`);
  if (createSummary) {
    await core.summary
      .addRaw(
        `Identified work items: ${(targetUrlPattern
          ? workItems.map(wrapWithMarkdownLink)
          : workItems
        ).join(', ')}`,
        true
      )
      .write();
  }

  const primaryWorkItem = workItems[0];
  const resultList = workItems.join(listDelimiter);
  const resultMarkdownList = workItems.map(x => `- ${x}`).join('\n');

  let primaryWorkItemLink, resultMarkdownLinks, resultMarkdownListLinks;
  if (targetUrlPattern) {
    primaryWorkItemLink = wrapWithMarkdownLink(primaryWorkItem);
    resultMarkdownLinks = workItems.map(wrapWithMarkdownLink).join(listDelimiter);
    resultMarkdownListLinks = workItems.map(wrapWithMarkdownLink).join('\n');
  }

  core.startGroup('Output variables');

  Object.entries({
    primary: primaryWorkItem,
    'primary-link': primaryWorkItemLink,
    result: workItems,
    'result-list': resultList,
    'result-markdown-list': resultMarkdownList,
    'result-markdown-links': resultMarkdownLinks || resultMarkdownList,
    'result-markdown-list-links': resultMarkdownListLinks || resultMarkdownList
  }).forEach(([name, value]) => {
    core.setOutput(name, value);
    console.info(`${name} = ${value}`);
  });

  core.endGroup();

  if (createEnvVariable) {
    core.startGroup('Output environment variables');

    Object.entries({
      PRIMARY_WORK_ITEM: primaryWorkItem,
      PRIMARY_WORK_ITEM_LINK: primaryWorkItemLink,
      WORK_ITEM_RESULT: workItems,
      WORK_ITEM_RESULT_LIST: resultList,
      WORK_ITEM_RESULT_MARKDOWN_LIST: resultMarkdownList,
      WORK_ITEM_RESULT_MARKDOWN_LINKS: resultMarkdownLinks || resultMarkdownList,
      WORK_ITEM_RESULT_MARKDOWN_LIST_LINKS: resultMarkdownListLinks || resultMarkdownList
    }).forEach(([name, value]) => {
      core.exportVariable(name, value);
      console.info(`${name} = ${value}`);
    });

    core.endGroup();
  }
}

run()
  .catch((error: Error) => {
    if (error instanceof PossibleError && !failOnError) {
      console.error(error.message);
      return;
    }
    core.setFailed(error.message);
  })
  .finally(() => {
    if (createEnvVariable) {
      core.exportVariable('WORK_ITEMS_COUNT', workItemsCount);
      core.exportVariable('WORK_ITEMS_FOUND', workItemsFound);
      core.info(`Set env var: WORK_ITEMS_COUNT = ${workItemsCount}`);
      core.info(`Set env var: WORK_ITEMS_FOUND = ${workItemsFound}`);
    }
    core.setOutput('count', workItemsCount);
    core.setOutput('found', workItemsFound);
    core.info(`Set output var: count = ${workItemsCount}`);
    core.info(`Set output var: found = ${workItemsFound}`);
  });
