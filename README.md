[![🛠️ Increment Version on Merge](https://github.com/im-open/get-work-items-action/actions/workflows/increment-version-on-merge.yml/badge.svg)](https://github.com/im-open/get-work-items-action/actions/workflows/increment-version-on-merge.yml)

# Get work items

Parses out work items from PR or release title, description and its related commits.

Prioritizes work items by:

1. PR title
2. PR description
3. Release body
4. Commits are last

## Pattern

Within the PR title, identifies one work item.

```
WE-1234: My Title
```

Within the description of the PR, identifies multiple work items.

## Resolved

If a work item exists in the title of the PR, it is considered resolved and the primary item.

For work items listed in the PR description or in commits by default they are not marked as resolved.
You may marked work items as resolved by adding one of the prefixes (similar to [closing a GitHub Issue]):

close
closes
closed
fix
fixes
fixed
resolve
resolves
resolved

`resolves TW-1234`

## Index

- [Inputs](#inputs)
- [Outputs](#outputs)
- [Usage Examples](#usage-examples)
- [Contributing](#contributing)
  - [Recompiling](#recompiling)
  - [Incrementing the Version](#incrementing-the-version)
- [Code of Conduct](#code-of-conduct)
- [License](#license)

## Inputs

| Parameter             | Is Required | Default             | Description                                                                                                                                                                                                         |
| --------------------- | ----------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `context`             | false       |                     | Identify work items in context input instead of the current PR or release context.                                                                                                                                  |
| `patterns`            | false       | `\b[a-zA-Z]+-\d+\b` | Expressions used in identifying work items.                                                                                                                                                                         |
| `to-delimited-list`   | false       | `false`             | Set output result to delimited list.                                                                                                                                                                                |
| `list-delimiter`      | false       |                     | Separate work items with this delimiter.                                                                                                                                                                            |
| `include-commits`     | false       | `false`             | Include searching for work items in commits found within the PR or release. Pulls up to 100 commits.<br/>If a branch, tag or sha is used instead, will look within commits even if this variable is set to `false`. |
| `reference`           | false       |                     | Release, tag, branch or sha to search for work items. You can also pass the fully-formed ref from `github.ref` context. If not used, defaults to the current workflows context.                                     |
| `github-token`        | false       |                     | If context is not provided, the GitHub token for interacting with the repository and gather PR contexts                                                                                                             |
| `create-env-variable` | false       | `false`             | Create environment variable `PRIMARY_WORK_ITEM` with the primary work item.                                                                                                                                         |
| `only-resolved`       | false       | `false`             | Only return in `result` output the resolved work items                                                                                                                                                              |
| `fail-on-missing`     | false       | `false`             | Fail if no work items are found                                                                                                                                                                                     |
| `fail-on-error`       | false       | `true`              | Fail on missing context                                                                                                                                                                                             |

> If you plan on including commits or a release, you must pass the secret.GITHUB_TOKEN into the action

## Outputs

| Output     | Description                                                           |
| ---------- | --------------------------------------------------------------------- |
| `result`   | List of all work items (resolved and orphaned) ordered by priority.   |
| `primary`  | Highest prioritized work item that is resolved. i.e. PR title.        |
| `resolved` | List of work items marked as resolved and in title of PR by priority. |

## Usage Examples

```yml
jobs:
  jobname:
    runs-on: ubuntu-latest
    steps:
      - name: Get work items from passed in context
        uses: im-open/get-work-items@v1
        with:
          context: 'WE-1234: PR Title Example'
          create-env-variable: true

        # Step variables
        env.PRIMARY_WORK_ITEM = 'WE-1234'
        outputs.primary = 'WE-1234'
        outputs.resolved = '["WE-1234"]'

      - name: Get work items from PR or Release
        uses: im-open/get-work-items@latest
        # Don't have to include anything else unless you plan on including commits
        # If you plan on including commits or a release, you must pass the secret.GITHUB_TOKEN into the action
```

> See workflow automated test for more examples

### Reusable Workflows

TBD. Reusable workflows that:

1. References this action in transitioning a Jira ticket during a successful deployment.
2. Verifies a Jira ticket exists and has the correct properties

## Contributing

When creating new PRs please ensure:

1. The action has been recompiled. See the [Recompiling](#recompiling) section below for more details.
2. For major or minor changes, at least one of the commit messages contains the appropriate `+semver:` keywords listed under [Incrementing the Version](#incrementing-the-version).
3. The `README.md` example has been updated with the new version. See [Incrementing the Version](#incrementing-the-version).
4. The action code does not contain sensitive information.

### Recompiling

If changes are made to the action's code in this repository, or its dependencies, you will need to re-compile the action.

```sh
# Installs dependencies and bundles the code
npm start

# Bundle the code (if dependencies are already installed)
npm run build
```

These commands utilize [esbuild](https://esbuild.github.io/getting-started/#bundling-for-node) to bundle the action and
its dependencies into a single file located in the `dist` folder.

### Incrementing the Version

This action uses [git-version-lite] to examine commit messages to determine whether to perform a major, minor or patch increment on merge. The following table provides the fragment that should be included in a commit message to active different increment strategies.
| Increment Type | Commit Message Fragment |
| -------------- | ------------------------------------------- |
| major | +semver:breaking |
| major | +semver:major |
| minor | +semver:feature |
| minor | +semver:minor |
| patch | _default increment type, no comment needed_ |

## Code of Conduct

This project has adopted the [im-open's Code of Conduct](https://github.com/im-open/.github/blob/main/CODE_OF_CONDUCT.md).

## License

Copyright &copy; 2022, Extend Health, LLC. Code released under the [MIT license](LICENSE).

[git-version-lite]: https://github.com/im-open/git-version-lite
