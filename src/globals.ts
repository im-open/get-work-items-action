import { context } from '@actions/github';

export const DEFAULT_WORK_ITEM_PATTERN = /\b[a-zA-Z]+-\d+\b/gi;
export const ENV_VAR_WORK_ITEM_NAME = 'PRIMARY_WORK_ITEM';
export const DEFAULT_BASE_REFERENCE = `main`;

export const repoFullName = `${context.repo.owner}/${context.repo.repo}`;

export type IContext = string;
export type WorkItem = string;
export enum ReferenceType {
  unknown = 'unknown',
  branch = 'branch',
  tag = 'tag',
  pr = 'pr',
  sha = 'sha'
}

export interface Reference {
  type: ReferenceType;
  value: string;
  sha?: string;
  branch?: string; // TODO: remove if we can use sha?
  ref?: string;
  pullNumber?: number;
}
