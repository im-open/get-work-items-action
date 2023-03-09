import * as core from '@actions/core';
import { IContext, Reference, ReferenceType } from './globals';

export function parseReference(rawReference: string): Reference {
  let type: ReferenceType = ReferenceType.unknown;
  const sanitizedReference = rawReference.trim();

  if (sanitizedReference.startsWith('refs/heads/')) {
    type = ReferenceType.branch;
  }
  if (sanitizedReference.startsWith('refs/tags/')) {
    type = ReferenceType.tag;
  }
  if (sanitizedReference.startsWith('refs/pull/')) {
    type = ReferenceType.pr;
  }
  if (sanitizedReference.startsWith('refs/pull/')) {
    type = ReferenceType.pr;
  }

  const parsedReferenceValue =
    type === ReferenceType.unknown
      ? sanitizedReference
      : sanitizedReference.replace(/^refs\/(heads|tags|pull)\//gi, '').trim();

  const reference = {
    value: parsedReferenceValue,
    type,
    fullyFormed: sanitizedReference === parsedReferenceValue ? undefined : sanitizedReference
  };
  core.debug(`Parsed Reference ${JSON.stringify(reference, undefined, 2)}`);

  return reference;
}

export function parsePullNumberFromReferenceValue(reference?: string) {
  const pullNumber = reference?.match(/^(?<number>\d+)\/merge/i)?.groups?.number;
  return pullNumber ? parseInt(pullNumber) : undefined;
}

export function reduceCommits(commits: IContext[]) {
  // TODO: order by commit date
  // Place newer commits as higher priority
  return commits.reverse();
}
