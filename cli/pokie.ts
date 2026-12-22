#!/usr/bin/env node
import fs from "fs";
import {createRequire} from "module";
import path from "path";
import {fileURLToPath} from "url";
import {dispatch} from "./dispatch.js";
import {registerCliCommands} from "./registerCliCommands.js";

// This compiled file always lives at "<cliPackageRoot>/dist/cli/pokie.js", regardless of how the
// running CLI actually got onto disk -- a dev checkout, an npm-linked target (Node's own module loader
// resolves a symlinked entry to its real, target-side path before import.meta.url is ever read), a
// tarball install, or an ordinary registry install all share that same two-levels-up shape. That makes
// this the one safe place for the CLI's own version and compiled client assets.
function ownPackageDir(): string {
    return path.dirname(fileURLToPath(import.meta.url));
}

function readOwnVersion(): string {
    const packageJsonPath = path.join(ownPackageDir(), "../../package.json");
    const pkg = JSON.parse(fs.readFileSync(packageJsonPath, "utf-8")) as {version: string};
    return pkg.version;
}

// The running core installation's root directory -- passed into every
// createPreparingRuntimePackageResolver() call (and StudioCommand) as `pokiePackageRoot`, so a
// materialized Blueprint's own "npm install" can resolve "@fromstan/pokie-core" against this exact
// installation (via withLocalPokieInstall) instead of a registry. The core package is a dependency of
// this CLI, not the CLI checkout itself, so resolve it through Node rather than assuming a sibling
// directory layout.
function readOwnPackageRoot(): string {
    const require = createRequire(import.meta.url);
    return path.dirname(require.resolve("@fromstan/pokie-core/package.json"));
}

// Where the compiled cli/client assets live relative to this compiled file (dist/cli/pokie.js) —
// computed once, here, and passed into ClientCommand/DevCommand, since resolving it needs
// import.meta.url (see those commands' own comments on why they don't compute it themselves).
// Built-in Studio symbol artwork packs ship beside this package's dist/ (assets/symbol-packs).
// Resolved here for the same import.meta.url reason as ownClientRoot().
function ownSymbolPackRoot(): string {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    return path.join(currentDir, "..", "..", "assets", "symbol-packs");
}

function ownClientRoot(): string {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    return path.join(currentDir, "client");
}

// Resolve the Studio package's compiled web UI when the UI package is present.
// Studio is an optional peer: terminal-only installs stay small and still own the
// `pokie` binary, while Studio's own bin sets POKIE_STUDIO_ROOT before delegating.
function ownStudioRoot(): string | undefined {
    const fromEnvironment = process.env.POKIE_STUDIO_ROOT?.trim();
    if (fromEnvironment !== undefined && fromEnvironment.length > 0) {
        return fromEnvironment;
    }
    for (const resolutionBase of [import.meta.url, path.join(process.cwd(), "package.json")]) {
        try {
            const require = createRequire(resolutionBase);
            const studioPackageRoot = path.dirname(require.resolve("@fromstan/pokie-studio/package.json"));
            return path.join(studioPackageRoot, "dist/client");
        } catch {
            // Try the project cwd next, then let StudioCommand explain how to install the UI.
        }
    }
    return undefined;
}

function run(): Promise<number> {
    const commands = registerCliCommands({
        version: readOwnVersion(),
        pokiePackageRoot: readOwnPackageRoot(),
        clientRoot: ownClientRoot(),
        studioRoot: ownStudioRoot(),
        symbolPackRoot: ownSymbolPackRoot(),
    });
    return dispatch(commands, process.argv, readOwnVersion());
}

run().then((exitCode) => {
    process.exitCode = exitCode;
});
