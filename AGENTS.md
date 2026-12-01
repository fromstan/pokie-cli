# Agent notes

## Checks

```bash
npm run typecheck
npm test
npm run build
```

Tests and builds use the published `@fromstan/pokie-core` and `@fromstan/pokie-studio` packages from
`node_modules`. Do not reintroduce sibling `../pokie-*` paths.

## Releases

Releases happen only on an explicit request, never on every push.

1. Wait until the matching `@fromstan/pokie-core` and `@fromstan/pokie-studio` versions are published.
2. On `develop`, bump the CLI version with `npm version <patch|minor|major> --no-git-tag-version` and bump
   both exact dependency versions to match.
3. Commit the bump.
4. Merge `develop` into `master` and run the full checks there.
5. Create the annotated `vX.Y.Z` tag on the `master` merge commit, not on `develop`.
6. Publish after core and alongside Studio, then verify the registry.
7. Never commit npm tokens; check `npm whoami` before publishing.

The detailed release order and smoke test live in
[`fromstan/pokie/RELEASING.md`](https://github.com/fromstan/pokie/blob/develop/RELEASING.md).
