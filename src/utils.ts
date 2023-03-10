import {IContext} from './globals';

export function reduceCommits(commits: IContext[]) {
  // TODO: order by commit date
  // Place newer commits as higher priority
  return commits.reverse();
}
