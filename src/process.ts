import { IContext } from './contexts';
import * as core from '@actions/core';

export type WorkItem = string;

export const WORK_ITEM_PATTERN = '\\b[a-zA-Z]+-\\d+\\b';

function identifyWorkItems(context: IContext, patterns: RegExp[]): WorkItem[] {
  if (!patterns) throw new TypeError('Missing pattern');

  const matches = patterns.reduce<RegExpMatchArray[]>(
    (accumulator, pattern) => [...accumulator, ...(context?.matchAll(pattern) ?? [])],
    []
  );

  core.debug(`Detailed matches: ${JSON.stringify(matches, undefined, 2)}`);
  return matches.flat().filter(workItem => workItem);
}

export default function processWorkItems(contexts: WorkItem[], patterns: RegExp[]): IContext[] {
  const identifiedWorkItems = contexts.flatMap(context => identifyWorkItems(context, patterns));
  if (identifiedWorkItems.length < 2) return identifiedWorkItems;

  return (
    identifiedWorkItems
      .filter(Boolean)
      .map(x => x.trim().toUpperCase())

      // Remove duplicates
      .filter((workItem, index, array) => workItem && array.indexOf(workItem) === index)
  );
}
