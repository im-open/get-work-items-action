import * as core from '@actions/core';
import { Context, ContextValue, WorkItem } from './globals';

const RESOLVER_SEPARATORS = [':', '=', '->'];

function identifyWorkItemsInContext(context: ContextValue, expressions: RegExp[]): WorkItem[] {
  if (!expressions) throw new TypeError('Missing pattern');

  // Utilize groups to accommodate for different expression structures
  const matches = expressions.reduce<WorkItem[]>((accumulator, expression) => {
    for (const match of context?.matchAll(expression) ?? []) {
      const { item } = match.groups ?? {};
      core.debug(`Work item matches: ${JSON.stringify(match, undefined)}`);
      accumulator.push(item);
    }
    return accumulator;
  }, []);

  return matches.filter(workItem => workItem);
}

export default function identifyWorkItemsInAllContexts(
  contexts: Context[],
  patterns: string[],
  resolverPrefixes: string[] = []
): WorkItem[] {
  const nonResolverExpressions = patterns.map(pattern => new RegExp(`(?<item>${pattern})`, 'gi'));

  // Join together resolver prefixes, wrapped by 0 or 3 max spaces
  const resolverExpressionPattern = resolverPrefixes.length
    ? String.raw`\b(?:${resolverPrefixes.join('|')})\b {0,3}?(?:${RESOLVER_SEPARATORS.join(
        '|'
      )})? {0,3}?`
    : undefined;

  // Example expression:
  // \b{resolverPrefixes}\b {separators} {workItem}
  // \b(?:resolve|close)\b ?(:|=)? ?(\b[a-zA-Z]+-\d+\b)
  const resolverExpressions = resolverExpressionPattern
    ? patterns.map(pattern => new RegExp(`${resolverExpressionPattern}(?<item>${pattern})`, 'gi'))
    : [];

  core.debug(
    `Computed expressions identifying work items:\n${(resolverPrefixes.length
      ? resolverExpressions
      : nonResolverExpressions
    ).join('\n')}`
  );

  const identifiedWorkItems = contexts.flatMap(context => {
    const { value, useResolver } =
      typeof context === 'string'
        ? {
            value: context,
            useResolver: true
          }
        : context;

    return identifyWorkItemsInContext(
      value,
      useResolver && resolverExpressions.length ? resolverExpressions : nonResolverExpressions
    );
  });

  return (
    identifiedWorkItems
      .filter(Boolean)
      .map(x => x.trim().toUpperCase())

      // Remove duplicates
      .filter((workItem, index, array) => workItem && array.indexOf(workItem) === index)
  );
}
