# POKIE CLI

[![npm version](https://img.shields.io/npm/v/@fromstan/pokie-cli?label=npm)](https://www.npmjs.com/package/@fromstan/pokie-cli)
[![license](https://img.shields.io/npm/l/@fromstan/pokie-cli.svg)](LICENSE)
[![node](https://img.shields.io/node/v/@fromstan/pokie-cli)](https://www.npmjs.com/package/@fromstan/pokie-cli)

The `pokie` command line: create, build, validate, simulate, replay and inspect video-slot games, or
open the local Studio.

Part of POKIE: [meta](https://github.com/sta-ger/pokie) ·
[core](https://github.com/sta-ger/pokie-core) · **CLI** ·
[Studio](https://github.com/sta-ger/pokie-studio) · [examples](https://github.com/sta-ger/pokie-examples)

## Install

```bash
npm install -g @fromstan/pokie-cli
pokie --help
```

Without a global install:

```bash
npx --package @fromstan/pokie-cli pokie --help
```

## What it does

- Opens local POKIE Studio and its project workflows.
- Authors a new Blueprint with `pokie create`, or prepares an existing project with `pokie init`.
- Builds TypeScript packages, WASM builds, outcome libraries, Stake Engine exports and PAR workbooks.
- Validates, simulates, inspects, replays and serves game packages.
- Runs exact math, optimization, provably-fair and certification commands.

## Quick start

```bash
pokie                         # open Studio Home
pokie .                       # open the current project in Studio
pokie <path>                  # open a specific project in Studio
pokie --help                  # command list without starting a server
```

Author and test a game without the browser:

```bash
pokie create demo --random --seed 42
pokie build demo.blueprint.json --target tsPackage --out demo-package
pokie validate demo-package
pokie sim demo-package --rounds 100000 --seed demo --out sim.json
pokie report sim.json
```

Other commands include `inspect`, `edit`, `reel`, `par`, `optimize`, `replay`, `run`, `serve`, `client`,
`dev`, `fairness`, `certification` and `diff`. Use `pokie <command> --help` for the exact grammar.

## Documentation

See [docs/cli.md](docs/cli.md) for the full command reference, flags, examples and Studio workflows.

Background on the library, exact math and simulation is in the
[core documentation](https://github.com/sta-ger/pokie-core/tree/master/docs).

## Requirements

POKIE requires Node `>=22.12.0`. The CLI installs the published `@fromstan/pokie-core` and
`@fromstan/pokie-studio` packages; no sibling checkout is required.

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
```

Tests and builds run against the exact published package versions declared in `package.json`.

## License

ISC — see [LICENSE](LICENSE).
