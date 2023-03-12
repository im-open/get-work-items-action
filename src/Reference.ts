export enum ReferenceType {
  unknown = 'unknown',
  branch = 'branch',
  tag = 'tag',
  pr = 'pr',
  sha = 'sha'
}

const REFS_HEADS = `refs/heads/`;
const REFS_TAGS = `refs/tags/`;
const REFS_PULL = `refs/pull/`;

function toUndefinedIfEmptyString(value?: string) {
  return value?.trim() ? value?.trim() : undefined;
}

export function parsePullNumberFromReferenceValue(reference?: string) {
  const pullNumber = reference?.match(/^(?<number>\d+)\/merge/i)?.groups?.number;
  return pullNumber ? parseInt(pullNumber) : undefined;
}

export default class GitReference {
  readonly raw: string;
  readonly short: string;
  readonly type: ReferenceType;
  readonly ref?: string;
  #sha?: string;

  protected constructor(type: ReferenceType, value?: string) {
    if (!type) throw new TypeError('Type is missing');

    if (value?.startsWith(REFS_HEADS) && type !== ReferenceType.branch) {
      throw new TypeError(`Type cannot be [${type}] when value contains ${REFS_HEADS}`);
    }
    if (value?.startsWith(REFS_TAGS) && type !== ReferenceType.tag) {
      throw new TypeError(`Type cannot be [${type}] when value contains ${REFS_TAGS}`);
    }
    if (value?.startsWith(REFS_PULL) && type !== ReferenceType.pr) {
      throw new TypeError(`Type cannot be [${REFS_PULL}] when value contains ${REFS_PULL}`);
    }

    const sanitized = value?.trim() || '';

    this.type = sanitized ? type : ReferenceType.unknown;
    this.short = GitReference.parseValue(value);
    this.raw = sanitized;

    if (!this.short || this.short === sanitized) return;
    this.ref = sanitized;
  }

  get value() {
    return this.ref || this.#sha || this.short || '';
  }

  get sha() {
    return this.#sha;
  }

  validate(sha?: string) {
    if (this.isEmptyOrUnknown) throw new Error('Cannot validate when type is unknown');
    if (this.#sha) throw new Error('Sha is already set');
    this.#sha = toUndefinedIfEmptyString(sha);
    return this;
  }

  get isTag() {
    return this.type === ReferenceType.tag;
  }

  get isBranch() {
    return this.type === ReferenceType.branch;
  }

  get isEmpty() {
    return !this.value;
  }

  get isUnknown() {
    return this.type === ReferenceType.unknown;
  }

  get isEmptyOrUnknown() {
    return this.isEmpty || this.isUnknown;
  }

  get isNotUnknown() {
    return !this.isUnknown;
  }

  get isValidated() {
    return !!this.#sha;
  }

  toString() {
    return `${this.type}:${this.ref || this.short || this.#sha || '{empty}'}`;
  }

  static parseValue(raw?: string) {
    if (!raw) return '';
    return raw.trim().replace(/^refs\/(heads|tags|pull)\//gi, '');
  }

  static parse(raw?: string) {
    let type: ReferenceType = ReferenceType.unknown;
    const sanitized = raw?.trim();
    if (!sanitized) return GitReference.Unknown();

    if (sanitized.startsWith(REFS_HEADS)) {
      type = ReferenceType.branch;
    }
    if (sanitized.startsWith(REFS_TAGS)) {
      type = ReferenceType.tag;
    }
    if (sanitized.startsWith(REFS_PULL)) {
      type = ReferenceType.pr;
    }

    const parsedValue = this.parseValue(raw);
    if (type === ReferenceType.pr) {
      const pullNumber = parsePullNumberFromReferenceValue(parsedValue);
      return pullNumber ? GitReference.PullRequest(pullNumber, raw) : GitReference.Unknown(raw);
    }

    return type == ReferenceType.unknown ? GitReference.Unknown(raw) : new GitReference(type, raw);
  }

  static for(reference: GitReference) {
    return new GitReference(reference.type, reference.value);
  }

  static Unknown(value?: string) {
    if (!value?.trim()) return new EmptyGitReference();
    return new UnknownGitReference(value);
  }

  static Sha(value: string) {
    if (!value?.trim()) return new EmptyGitReference();
    return new GitReference(ReferenceType.sha, value);
  }

  static Tag(value: string) {
    if (!value?.trim()) return new EmptyGitReference();
    return new GitReference(ReferenceType.tag, value);
  }

  static Branch(value: string) {
    if (!value?.trim()) return new EmptyGitReference();
    return new GitReference(ReferenceType.branch, value);
  }

  static PullRequest(pullNumber: number, value?: string) {
    if (!value?.trim()) return new EmptyGitReference();
    return new PullRequestReference(pullNumber, value);
  }
}

export class EmptyGitReference extends GitReference {
  constructor() {
    super(ReferenceType.unknown, '');
  }
}

export class UnknownGitReference extends GitReference {
  constructor(value?: string) {
    super(ReferenceType.unknown, value);
  }
}

export class PullRequestReference extends GitReference {
  readonly pullNumber: number;
  constructor(pullNumber: number, value?: string) {
    super(ReferenceType.pr, value);
    this.pullNumber = pullNumber;
  }
}
