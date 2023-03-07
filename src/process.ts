import { IContext } from './contexts';
import * as core from '@actions/core';

export type WorkItem = string;

const WORK_ITEM_PATTERN = '\\b[a-zA-Z]+-\\d+\\b';

function identifyWorkItems(context: IContext, pattern: RegExp): WorkItem[] {
  if (!pattern) throw new TypeError('Missing pattern');

  const matches = [...(context?.matchAll(pattern) ?? [])];

  core.debug(`Detailed matches: ${JSON.stringify(matches, undefined, 2)}`);
  return matches.flat().filter(workItem => workItem);
}

function reduceWorkItems(identifiedWorkItems: IContext[]) {
  if (identifiedWorkItems.length < 2) return identifiedWorkItems;

  // Remove duplicates
  return identifiedWorkItems.filter(
    (workItem, index, array) => workItem && array.indexOf(workItem) === index
  );
}

export default function processWorkItems(contexts: WorkItem[], pattern: RegExp): IContext[] {
  const identifiedWorkItems = contexts.flatMap(context => identifyWorkItems(context, pattern));
  return reduceWorkItems(identifiedWorkItems).map(workItem => workItem.trim());
}

export { WORK_ITEM_PATTERN };
