# POKIE CLI

The `pokie` command-line interface.

```bash
npm install -g @fromstan/pokie-cli
pokie --help
```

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

## Documentation

See [docs/cli.md](docs/cli.md) for the full command reference and Studio workflows.

## License

ISC — see [LICENSE](LICENSE).
