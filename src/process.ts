import { IContext } from './contexts';
// import * as core from '@actions/core';

export type IWorkItem = string;

const WORK_ITEM_PATTERN = '\\b[a-zA-Z]+-\\d+\\b';

function identifyWorkItems(context: IContext, pattern: RegExp): Array<IWorkItem> {
  if (!pattern) throw new TypeError('Missing pattern');

  const matches = [...(context?.matchAll(pattern) ?? [])];
  console.log('matches', matches);
  return matches.flat().filter(workItem => workItem);
}

function reduceWorkItems(identifiedWorkItems: Array<IContext>): Array<IWorkItem> {
  if (identifiedWorkItems.length < 2) return identifiedWorkItems;

  // Remove duplicates
  return identifiedWorkItems.filter(
    (workItem, index, array) => workItem && array.indexOf(workItem) === index
  );
}

export default function processWorkItems(
  contexts: Array<IWorkItem>,
  pattern: RegExp
): Array<IWorkItem> {
  const identifiedWorkItems = contexts.flatMap(context => identifyWorkItems(context, pattern));
  return reduceWorkItems(identifiedWorkItems).map(workItem => workItem.trim());
}

export { WORK_ITEM_PATTERN };
