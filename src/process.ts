import { IContext } from './contexts';
// import * as core from '@actions/core';

const WORK_ITEM_PATTERN = '\b[a-zA-Z]+-\d+\b';

function identifyWorkItems(context: IContext, pattern: RegExp): Array<string> {
  if (!pattern) throw new TypeError('Missing pattern');

  const matches = [...context?.matchAll(pattern) ?? []];
  return matches.flat().filter(workItem => workItem);
}

function reduceWorkItems(identifiedWorkItems: Array<string>) {
  if (identifiedWorkItems.length < 2) return identifiedWorkItems;

  const [titleWorkItem, ...rest] = identifiedWorkItems;

  // count, distinct

  return [titleWorkItem].concat([]);
}

export default {
  WORK_ITEM_PATTERN,
  identifyWorkItems,
  reduceWorkItems
}
