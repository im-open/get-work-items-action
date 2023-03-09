export const DEFAULT_WORK_ITEM_PATTERN = /\b[a-zA-Z]+-\d+\b/gi;
export const ENV_VAR_WORK_ITEM_NAME = 'PRIMARY_WORK_ITEM';

export type IContext = string;
export type WorkItem = string;
export enum ReferenceType {
  unknown = 'unknown',
  branch = 'branch',
  tag = 'tag',
  pr = 'pr'
}

export interface Reference {
  value: string;
  fullyFormed?: string;
  type: ReferenceType;
}
