# POKIE CLI

The `pokie` command-line interface.

```bash
npm install -g @fromstan/pokie-cli
pokie --help
```

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
```

Tests and builds run against the exact published `@fromstan/pokie-core` and
`@fromstan/pokie-studio` versions declared in `package.json`. No sibling checkout is required.

## Usage

```bash
pokie
pokie .
pokie create demo
pokie build demo.blueprint.json --target tsPackage --out demo-package
```

The CLI owns the `pokie` binary. It launches Studio through `@fromstan/pokie-studio`.

## Documentation

See [docs/cli.md](docs/cli.md) for the full command reference and Studio workflows.

## License

ISC — see [LICENSE](LICENSE).
