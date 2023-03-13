import { REFS_HEADS, REFS_PREFIXES_EXPRESSION, REFS_PULL, REFS_TAGS } from './globals';

export enum ReferenceType {
  unknown = 'unknown',
  branch = 'branch',
  tag = 'tag',
  pr = 'pr',
  sha = 'sha'
}

const referenceTypeMapper = {
  [ReferenceType.branch]: REFS_HEADS,
  [ReferenceType.tag]: REFS_TAGS,
  [ReferenceType.pr]: REFS_PULL
} as Record<ReferenceType, string>;
const referenceTypeMapperEntries = Object.entries(referenceTypeMapper) as [ReferenceType, string][];

function toUndefinedIfEmptyString(value?: string) {
  return value?.trim() ? value?.trim() : undefined;
}

export function parsePullNumberFromShortReference(reference?: string) {
  const pullNumber = reference?.match(/^(?<number>\d+)\/merge/i)?.groups?.number;
  return pullNumber ? parseInt(pullNumber) : undefined;
}

export default class GitReference {
  readonly raw: string;
  readonly type: ReferenceType;
  readonly short?: string;
  readonly ref?: string;
  #sha?: string;

  protected constructor(type: ReferenceType, value?: string) {
    if (!type) throw new TypeError('Type is missing');
    const sanitized = value?.trim() || '';
    const short = GitReference.parseShort(sanitized);

    const typeFromValue = GitReference.parseType(sanitized);
    if (typeFromValue !== ReferenceType.unknown && type === ReferenceType.unknown) {
      throw new TypeError(
        `Cannot be type [${type}] when value contains ref [${value}] indicating type [${typeFromValue}]`
      );
    }

    this.type = sanitized ? type : ReferenceType.unknown;
    this.raw = sanitized;

    if (type === ReferenceType.sha) {
      this.#sha = sanitized;
    } else {
      this.short = short;
    }

    const prefix = referenceTypeMapper[type];
    if (!prefix || !short) return;
    this.ref = `${prefix}${short}`;
  }

  get value() {
    return this.ref || this.#sha || this.short || '';
  }

  get sha() {
    return this.#sha;
  }

  isSame(reference: GitReference) {
    if (this.isEmptyOrUnknown || reference.isEmptyOrUnknown) return false;
    if (this.isValidated && reference.isValidated) return this.sha === reference.sha;
    if (this.isFullyQualified && reference.isFullyQualified) return this.ref === reference.ref;
    return this.type === reference.type && this.short === reference.short;
  }

  validate(sha?: string) {
    if (this.isEmptyOrUnknown) throw new Error('Cannot validate when type is unknown');
    if (this.#sha) throw new Error('Sha is already set');
    this.#sha = toUndefinedIfEmptyString(sha);
    return this;
  }

  get isValidated() {
    return this.isKnown && !!this.#sha;
  }

  get isFullyQualified() {
    return !!this.ref;
  }

  get isValidatedOrFullyQualified() {
    return this.isValidated || this.isFullyQualified;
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

  get isKnown() {
    return !this.isUnknown;
  }

  toString() {
    return `${this.type}:${this.ref || this.short || this.#sha || '{empty}'}`;
  }

  toJSON() {
    return {
      ...this,
      sha: this.#sha,
      isValidated: this.isValidated
    };
  }

  static parseShort(raw?: string) {
    if (!raw) return '';
    return raw.trim().replace(REFS_PREFIXES_EXPRESSION, '');
  }

  static parseType(raw?: string): ReferenceType {
    const sanitized = raw?.trim();
    if (!sanitized) return ReferenceType.unknown;

    for (const [type, prefix] of referenceTypeMapperEntries) {
      if (sanitized.startsWith(prefix)) {
        return type;
      }
    }
    return ReferenceType.unknown;
  }

  static parse(raw?: string) {
    const type = GitReference.parseType(raw);
    const short = this.parseShort(raw);

    if (type === ReferenceType.pr) {
      const pullNumber = parsePullNumberFromShortReference(short);
      return pullNumber ? GitReference.PullRequest(pullNumber, raw) : GitReference.Unknown(raw);
    }

    return type == ReferenceType.unknown ? GitReference.Unknown(raw) : new GitReference(type, raw);
  }

  static for(reference: GitReference) {
    return new GitReference(reference.type, reference.value);
  }

  static Empty() {
    return new EmptyGitReference();
  }

  static Unknown(value?: string) {
    if (!value?.trim()) return GitReference.Empty();
    return new UnknownGitReference(value);
  }

  static Sha(value: string) {
    if (!value?.trim()) return GitReference.Empty();
    return new GitReference(ReferenceType.sha, value);
  }

  // TODO: remove
  static Tag(value: string) {
    if (!value?.trim()) return GitReference.Empty();
    return new GitReference(ReferenceType.tag, value);
  }

  // TODO: remove
  static Branch(value: string) {
    if (!value?.trim()) return GitReference.Empty();
    return new GitReference(ReferenceType.branch, value);
  }

  static PullRequest(pullNumber: number, value?: string) {
    if (!value?.trim()) return GitReference.Empty();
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

  toJSON() {
    return super.toJSON();
  }
}
