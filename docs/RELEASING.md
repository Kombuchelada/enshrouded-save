# Releasing

A release is a version in `package.json`, a section for it in `CHANGELOG.md`, and a `v<version>`
tag. Pushing the tag runs `.github/workflows/release.yml`, which:

1. checks that the tag matches `package.json`'s version;
2. takes the release notes from `CHANGELOG.md` (`scripts/release-notes.sh`), and stops if the
   version has no section there;
3. runs `pnpm check`;
4. publishes the package to npm with provenance, through npm's trusted publishing;
5. makes the GitHub release with those notes.

## Steps

1. On a branch, bump `version` in `package.json` (semver: a new export or CLI command is a
   minor version, a fix a patch; before 1.0, a change to an existing output's shape is a minor).
2. In `CHANGELOG.md`, rename `## [Unreleased]` to `## [<version>] - <date>`, add a fresh empty
   `## [Unreleased]` above it, and update the links at the bottom. Keep each entry on one line:
   GitHub shows every newline in release notes as a line break.
3. Check the notes: `scripts/release-notes.sh <version>`.
4. Open a PR, and merge it once CI passes.
5. Tag the merge commit and push the tag:

   ```sh
   git switch main && git pull
   git tag v<version> && git push origin v<version>
   ```

6. Watch the Release run. When it's done, the version is on
   [npm](https://www.npmjs.com/package/enshrouded-save) with a provenance badge, and on the
   [Releases](https://github.com/Kombuchelada/enshrouded-save/releases) page.

## One-time setup: npm trusted publishing

The workflow publishes without a token: npm trusts this repository's `release.yml` to publish
the package. That trust is set once, by a package owner, after the first version exists on npm:

```sh
npm login
npm trust github enshrouded-save --repo Kombuchelada/enshrouded-save --file release.yml
```

(or on npmjs.com: the package's Settings, Trusted Publisher, GitHub Actions, with the same
repository and workflow file). With it set, consider also turning on "Require two-factor
authentication and disallow tokens" there, so only the workflow can publish.

The first version, 0.1.0, was published by hand with `npm publish` from a clean checkout of
its tag, since trust can only be set on a package that exists.

## The names table

A game update can add items the table doesn't know. Rebuild it on a machine with the game
client installed (`scripts/build-names.py`; its header says how), commit `data/names.json`,
and release a patch version noting the update under `### Changed`.
