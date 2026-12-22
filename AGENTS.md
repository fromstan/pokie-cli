# Agent notes

## Checks

```bash
npm run typecheck
npm test
npm run build
```

Tests and builds use the published `@fromstan/pokie-core` package from `node_modules`. The Studio
application/server layer lives in this package and is covered by `tests/server`. Do not reintroduce
sibling `../pokie-*` paths.

## Git

Push every commit to `origin/develop` without waiting to be asked. Run the relevant checks first,
never force-push, and keep tags/releases explicit.

## Releases

Releases happen only on an explicit request, never on every push.

1. On `develop`, bump the CLI version with `npm version <patch|minor|major> --no-git-tag-version`.
2. Commit the bump.
3. Merge `develop` into `master` and run the full checks there.
4. Create the annotated `vX.Y.Z` tag on the `master` merge commit, not on `develop`.
5. Publish, then verify the registry.
6. Never commit npm tokens; check `npm whoami` before publishing.

Versions are independent per package, and `@fromstan/*` dependencies use caret ranges. Do not bump
the core dependency just because the CLI version changed.

The detailed release order and smoke test live in
[`fromstan/pokie/RELEASING.md`](https://github.com/fromstan/pokie/blob/develop/RELEASING.md).
