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

During local package development, link the sibling checkouts so the CLI exercises uncommitted core and
Studio code:

```bash
npm install ../pokie-core ../pokie-studio
```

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
