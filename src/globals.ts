import { context } from '@actions/github';

export type ContextValue = string;
export interface IContextResolver {
  value: ContextValue;
  useResolver: boolean;
}

export type Context = IContextResolver | ContextValue;

export type WorkItem = string;

export class PossibleError extends Error {
  constructor(message?: string) {
    super(message);
  }
}

export const ENV_VAR_WORK_ITEM_NAME = 'PRIMARY_WORK_ITEM';

export const REFS_HEADS = `refs/heads/`;
export const REFS_TAGS = `refs/tags/`;
export const REFS_PULL = `refs/pull/`;
export const REFS_PREFIXES_EXPRESSION = /^refs\/(heads|tags|pull)\//gi;

export const repoFullName = `${context.repo.owner}/${context.repo.repo}`;
export const isPullRequest =
  context.eventName === 'pull_request' || context.eventName === 'pull_request_target';
