import { context } from '@actions/github';

export const DEFAULT_WORK_ITEM_PATTERN = /\b[a-zA-Z]+-\d+\b/gi;
export const ENV_VAR_WORK_ITEM_NAME = 'PRIMARY_WORK_ITEM';
export const DEFAULT_BASE_REFERENCE = `main`;

export const repoFullName = `${context.repo.owner}/${context.repo.repo}`;
export const isPullRequest = context.eventName === 'pull_request';

export type IContext = string;
export type WorkItem = string;

export class PossibleError extends Error {
  constructor(message?: string) {
    super(message);
  }
}
