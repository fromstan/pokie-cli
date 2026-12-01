# POKIE CLI

The `pokie` command-line interface.

## Development

During the migration, link the sibling core and Studio checkouts once:

```bash
npm install ../pokie-core ../pokie-studio
npm run typecheck
npm test
npm run build
```

After `@fromstan/pokie-core@2.0.0` and `@fromstan/pokie-studio@2.0.0` are published, a plain
`npm install` works.

## Usage

```bash
pokie
pokie .
pokie create demo
pokie build demo.blueprint.json --target tsPackage --out demo-package
```

The CLI owns the `pokie` binary. It launches Studio through `@fromstan/pokie-studio`.

## License

ISC — see [LICENSE](LICENSE).
