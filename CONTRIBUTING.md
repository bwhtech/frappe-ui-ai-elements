# Contributing

## Set up

You need Node.js 24 and npm 11.

```bash
git clone https://github.com/bwhtech/frappe-ui-ai-elements.git
cd frappe-ui-ai-elements
npm install
npm run dev
```

`npm run dev` starts the demo:

- `/` is the gallery. It shows every element with fixture data.
- `/playground.html` is the playground. Pick an element, change its props, try worst-case data, dark mode and narrow widths, or replay a scripted agent turn. The URL keeps the state, so a link reproduces it.

## Commands

| Command                   | What it does                                                                                                                             |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`             | Starts the demo.                                                                                                                         |
| `npm run check`           | Checks the format (oxfmt), lints (oxlint) and type-checks (vue-tsc). CI runs it on every pull request, and npm runs it before a publish. |
| `npm run fmt`             | Formats every file with oxfmt.                                                                                                           |
| `npm run lint`            | Lints with oxlint.                                                                                                                       |
| `npm run typecheck`       | Type-checks the library and the demo.                                                                                                    |
| `npm test`                | Runs the unit tests in `tests/`. CI and the release workflow run them too.                                                               |
| `npm run build`           | Builds the library into `dist/`: one ES module for each source file, and type declarations in `dist/types/`.                             |
| `npm run build:demo`      | Builds the demo into `demo-dist/`.                                                                                                       |
| `npm run build:demo:dist` | Builds the demo against `dist/`, to check that the built package works in an app.                                                        |
| `npm run release`         | Releases a version. See [Release a version](#release-a-version).                                                                         |

frappe-ui ships `.vue` files that need the TypeScript 5 API, and TypeScript 7 does not have it. `scripts/vue-tsc.cjs` and `vite.shared.ts` point vue-tsc and the Vue compiler at the TypeScript 5 copy that frappe-ui installs.

## Make a change

1. Make a branch from `develop`.
2. Make the change. If it changes how an element looks, check it in the gallery in light mode, dark mode and at phone width.
3. Run `npm run fmt`, then `npm run check` and `npm test`.
4. Open a pull request against `develop`. The pull request title becomes a line in the release notes, so write it for the people who use the package. For example, "Keep a wide formula inside the reply".

Use commit prefixes so the release workflow can pick the next version when changes are backported to `main`:

- `feat:` — minor release (`1.8.0` → `1.9.0`).
- `fix:`, `perf:`, `revert:`, or an unprefixed subject — patch release (`1.8.0` → `1.8.1`).
- `docs:`, `test:`, `chore:`, `ci:`, `build:`, `style:`, `refactor:` — no release on their own.
- `feat!:` or a `BREAKING CHANGE:` footer — stops the auto-release so a major version is released by hand.

For a change that people must act on, such as a removed prop, also add a line to `CHANGELOG.md`.

## Release a version

Pull requests land on `develop`, where CI runs without publishing. Backporting a pull request to `main` and merging it publishes to npm.

### Normal release (backport to `main`)

1. Add the `backport main` label to a pull request targeting `develop` before merging it. (If it was already merged without the label, comment `/backport` on the pull request or run the Backport workflow manually with the PR number.)
2. When the pull request is merged into `develop`, [the backport workflow](.github/workflows/backport.yml) cherry-picks its commits onto `main` and opens a backport pull request (`<title> (backport #N)`). If a cherry-pick conflicts, it comments on the original pull request with the manual cherry-pick steps.
3. Merge the backport pull request into `main`.

The merge into `main` starts [the release workflow](.github/workflows/release.yml). It computes the next version from the commits since the last tag, runs `npm run check`, `npm test`, `npm run build` and `npm run build:demo:dist`, publishes to npm, commits `Release vX.Y.Z` and tag `vX.Y.Z` on `main`, and creates the GitHub release.

For an urgent hotfix, branch off `main` and merge directly into `main` (then cherry-pick to `develop` if needed).

### Major version or prerelease

Auto-release stops on breaking changes and does not cut prereleases. For those, release by hand on `main`:

1. Check out `main` and pull the latest commits.
2. Run `npm run release`.
3. Pick the version:
   - **major** (`1.8.0` → `2.0.0`) for changes that break existing code.
   - A prerelease, such as `1.9.0-beta.0`, publishes to the `next` tag on npm. `latest` stays on the last stable version.

The command runs `npm run check`, sets the version in `package.json` and `package-lock.json`, commits "Release v2.0.0", tags `v2.0.0` and pushes both. The tag triggers [the release workflow](.github/workflows/release.yml) to check, build, publish, and create the GitHub release.

### How the workflow publishes

The workflow uses [npm trusted publishing](https://docs.npmjs.com/trusted-publishers). npm gives the workflow a short-lived token for each run, so no npm token is stored in GitHub. npm also adds a provenance statement to each version, which links it to the commit and the workflow run. Provenance needs a public repository.

The package settings on npmjs.com hold the trusted publisher:

| Field             | Value                   |
| ----------------- | ----------------------- |
| Publisher         | GitHub Actions          |
| Organization      | `bwhtech`               |
| Repository        | `frappe-ui-ai-elements` |
| Workflow filename | `release.yml`           |
| Environment       | (empty)                 |
| Allowed actions   | Allow `npm publish`     |

The workflow runs `npm publish`, so "Allow `npm publish`" must be on. Without it, the workflow can only stage a version, and each release waits for approval on npmjs.com. A prerelease uses `npm publish --tag next`, so it does not need "Allow `npm dist-tag`".

npm does not let you change these fields later. If you rename `release.yml`, delete the trusted publisher on npmjs.com and add a new one. Otherwise the publish fails.

The finalize job pushes the version bump commit to `main` with `GITHUB_TOKEN`, and the backport workflow pushes backport branches with `BACKPORT_TOKEN` (if set) or `GITHUB_TOKEN`. Setting a fine-grained PAT (`Contents: write`, `Pull requests: write`) as repo secret `BACKPORT_TOKEN` makes `ci.yml` run automatically on bot-opened backport pull requests. If branch protection or rulesets are added to `main` later, allow GitHub Actions (or the `BACKPORT_TOKEN` actor) to bypass push rules.

### The first release

npm sets up a trusted publisher only for a package that exists. So version 1.0.0 is published by hand:

1. Merge the release setup into `main`, and check out `main`.
2. Run `npm login`, then `npm publish`. npm runs `npm run check` and `npm run build` first.
3. Push the tag: `git tag v1.0.0 && git push origin v1.0.0`. The release workflow sees that 1.0.0 is on npm already. It skips the publish and creates the GitHub release.

Then set up the trusted publisher for later releases:

1. On npmjs.com, open the package settings and add the trusted publisher from the table above.
2. Release the next version within 2 days. npm deletes a trusted publisher that has not published within 2 days of its creation. If that happens, add it again just before the next release.
3. After the first publish from the workflow, set "Publishing access" to "Require two-factor authentication and disallow tokens". Only the workflow and people with 2FA can then publish.

## The demo on GitHub Pages

[The Pages workflow](.github/workflows/pages.yml) builds the gallery and the playground on each push to `main` and deploys them to https://bwhtech.github.io/frappe-ui-ai-elements/. In the repository settings, under **Pages**, the source must be **GitHub Actions**.
