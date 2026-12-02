<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/fromstan/pokie/master/docs/assets/brand/pokie-logo-dark.png">
    <img src="https://raw.githubusercontent.com/fromstan/pokie/master/docs/assets/brand/pokie-logo.png" alt="POKIE" width="280">
  </picture>
</p>

<h1 align="center">POKIE CLI</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/@fromstan/pokie-cli"><img src="https://img.shields.io/npm/v/@fromstan/pokie-cli?label=npm" alt="npm version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/npm/l/@fromstan/pokie-cli.svg" alt="license"></a>
  <a href="https://www.npmjs.com/package/@fromstan/pokie-cli"><img src="https://img.shields.io/node/v/@fromstan/pokie-cli" alt="node"></a>
</p>

The `pokie` command line: create, build, validate, simulate, replay and inspect video-slot games.
When Studio is installed, the same command also opens the local Studio.

Part of POKIE: [meta](https://github.com/fromstan/pokie) ·
[core](https://github.com/fromstan/pokie-core) · **CLI** ·
[Studio](https://github.com/fromstan/pokie-studio) · [examples](https://github.com/fromstan/pokie-examples)

## Install

```bash
npm install -g @fromstan/pokie-cli
pokie --help
```

This terminal-only install stays lean. For the browser Studio UI, install
`@fromstan/pokie` (all-in-one) or `@fromstan/pokie-studio` alongside the CLI.

In a project:

```bash
npm install @fromstan/pokie-cli
npx pokie --help
```

For a one-off run without installing, use the scoped package name:

```bash
npx @fromstan/pokie-cli --help
```

A bare `npx pokie` in an empty directory can resolve the unrelated legacy unscoped
`pokie` package instead; install `@fromstan/pokie-cli` first or use the scoped name.
The CLI does not install the Studio UI by itself.

## What it does

- Opens local POKIE Studio and its project workflows when `@fromstan/pokie-studio` is installed.
- Authors a new Blueprint with `pokie create`, or prepares an existing project with `pokie init`.
- Builds TypeScript packages, WASM builds, outcome libraries, Stake Engine exports and PAR workbooks.
- Validates, simulates, inspects, replays and serves game packages.
- Runs exact math, optimization, provably-fair and certification commands.

## Quick start

```bash
pokie --help                  # command list without starting a server
pokie create demo --random --seed 42

# With Studio installed (npm install @fromstan/pokie or @fromstan/pokie-studio):
pokie                         # open Studio Home
pokie .                       # open the current project in Studio
pokie <path>                  # open a specific project in Studio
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
[core documentation](https://github.com/fromstan/pokie-core/tree/master/docs).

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
