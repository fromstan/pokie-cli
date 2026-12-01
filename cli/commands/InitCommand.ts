import {Command} from "commander";
import fs from "fs";
import path from "path";
import {
    buildPackageJsonPatch,
    PackageJsonLike,
    PokieGamePackageValidating,
    PokieGamePackageValidator,
    RuntimePreparationCancelledError,
    GamePackageMergeOverrides,
    GamePackageMerger,
    GamePackageMerging,
    GamePackagePreparationError,
    GamePackagePreparationPhase,
    extractNpmStderr,
    PackageCommandRunning,
    runPackageCommand,
    ScaffoldResult,
} from "@fromstan/pokie-core";
import {CliCommandHandling} from "../CliCommandHandling.js";
import {createCommanderCliCommand, isCommanderHelpDisplay, translateCommanderError} from "./internal/CommanderCliAdapter.js";
import {isValidNpmPackageName, isValidSemver} from "./internal/packageMetadataValidation.js";
import {quoteShellArgument} from "./internal/quoteShellArgument.js";

const USAGE =
    "Usage: pokie init [directory] [--package-name <name>] [--game-id <id>] [--game-name <name>] " +
    "[--version <version>] [--yes] [--no-install] [--no-prepare]";

type ParsedInitArgs = {
    directory: string;
    packageName?: string;
    gameId?: string;
    gameName?: string;
    version?: string;
    yes: boolean;
    install: boolean;
    prepare: boolean;
};

// True for a directory this command should refuse to touch without an explicit --yes: it already
// exists, already has *something* in it, and that something isn't recognizable as this tool's own
// earlier work (a package.json this command itself has already patched -- see isCompatiblePokiePackage).
// An empty or not-yet-existing directory, and a directory this command already merged into (a retry
// after a failed install/build, or simply running "pokie init" again), both return false -- neither
// ever needs --yes.
export function defaultDirectoryNeedsConfirmation(resolvedDir: string): boolean {
    if (!fs.existsSync(resolvedDir)) {
        return false;
    }
    if (fs.readdirSync(resolvedDir).length === 0) {
        return false;
    }

    const packageJsonPath = path.join(resolvedDir, "package.json");
    if (!fs.existsSync(packageJsonPath)) {
        return true;
    }
    try {
        const pkg = JSON.parse(fs.readFileSync(packageJsonPath, "utf-8")) as PackageJsonLike;
        return !isCompatiblePokiePackage(pkg);
    } catch {
        return true;
    }
}

// Merely depending on "pokie" doesn't prove a package.json is this tool's own earlier work -- any npm
// project that uses pokie as a library would match that. "pokie.entry" is different: GamePackageMerger
// (buildPackageJsonPatch) always writes it, atomically alongside main/exports/scripts.build, to the
// exact same fixed path every time it patches package.json, and no other tool has a reason to write
// that specific field. So a package.json whose own "pokie.entry" already matches what a fresh merge
// would write there is unambiguously a package this command already merged into (or one authored to be
// resumable by it) -- safe to retry without --yes -- while one that merely lists "pokie" as a dependency
// is not.
function isCompatiblePokiePackage(pkg: PackageJsonLike): boolean {
    const requiredEntry = buildPackageJsonPatch({}, "0.0.0").pokie?.entry;
    return pkg.pokie?.entry !== undefined && pkg.pokie.entry === requiredEntry;
}

// These overrides are copied into package.json verbatim by GamePackageMerger (its own contract leaves
// validation to the caller), so an invalid value here would otherwise produce a package that
// `npm publish` rejects -- while "pokie init" still reports it as prepared and verified. Validate them
// before any filesystem work, and point at the exact accepted shape instead of silently rewriting what
// the user typed.


// GamePackageMerger parses package.json itself, so a malformed or non-object file used to surface as
// a bare SyntaxError or "Cannot read properties of null (reading 'name')" with no file name and no
// next step. Check the common cases first; the merger's own parse remains the authority afterwards.
function describeExistingPackageJsonProblem(projectRoot: string): string | undefined {
    const packageJsonPath = path.join(projectRoot, "package.json");
    if (!fs.existsSync(packageJsonPath)) {
        return undefined;
    }

    let stats: fs.Stats;
    try {
        stats = fs.statSync(packageJsonPath);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
            return undefined;
        }
        return `"${packageJsonPath}" could not be inspected: ${error instanceof Error ? error.message : String(error)}`;
    }
    if (!stats.isFile()) {
        return `"${packageJsonPath}" is not a regular file. Replace it with a package.json file, then run "pokie init ${quoteShellArgument(projectRoot)}" again.`;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(fs.readFileSync(packageJsonPath, "utf-8"));
    } catch (error) {
        if (error instanceof SyntaxError) {
            return `"${packageJsonPath}" is not valid JSON: ${error.message}\nFix its JSON syntax, then run "pokie init ${quoteShellArgument(projectRoot)}" again.`;
        }
        return `"${packageJsonPath}" could not be read: ${error instanceof Error ? error.message : String(error)}\nFix it, then run "pokie init ${quoteShellArgument(projectRoot)}" again.`;
    }

    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        return `"${packageJsonPath}" must contain a JSON object for POKIE to merge package fields.\nFix it, then run "pokie init ${quoteShellArgument(projectRoot)}" again.`;
    }

    const record = parsed as Record<string, unknown>;
    for (const field of ["name", "version"] as const) {
        if (record[field] !== undefined && typeof record[field] !== "string") {
            return (
                `"${packageJsonPath}" has an invalid "${field}" field: expected a string.\n` +
                `Fix it, then run "pokie init ${quoteShellArgument(projectRoot)}" again.`
            );
        }
    }
    for (const field of ["scripts", "dependencies", "devDependencies", "pokie"] as const) {
        const value = record[field];
        if (value !== undefined && (typeof value !== "object" || value === null || Array.isArray(value))) {
            return (
                `"${packageJsonPath}" has an invalid "${field}" field: expected an object.\n` +
                `Fix it, then run "pokie init ${quoteShellArgument(projectRoot)}" again.`
            );
        }
    }

    return undefined;
}

function validateOverrideValues(parsed: ParsedInitArgs): string | undefined {
    const packageName = parsed.packageName?.trim();
    if (packageName !== undefined && packageName.length > 0) {
        if (!isValidNpmPackageName(packageName)) {
            return (
                `--package-name ${JSON.stringify(packageName)} is not a valid npm package name. Use lowercase letters, ` +
                `digits, hyphens, dots or underscores -- optionally as "@scope/name" -- without spaces or uppercase. ${USAGE}`
            );
        }
    }

    const version = parsed.version?.trim();
    if (version !== undefined && version.length > 0 && !isValidSemver(version)) {
        return (
            `--version ${JSON.stringify(version)} is not a valid semantic version. Use "MAJOR.MINOR.PATCH", optionally ` +
            `with a prerelease/build suffix (for example "1.2.3-beta.1"). ${USAGE}`
        );
    }

    return undefined;
}

export class InitCommand implements CliCommandHandling {
    private readonly merger: GamePackageMerging;
    private readonly runCommand: PackageCommandRunning;
    private readonly validator: PokieGamePackageValidating;
    private readonly directoryNeedsConfirmation: (resolvedDir: string) => boolean;
    private readonly hasInstalledDependencies: (resolvedDir: string) => boolean;
    private readonly pokiePackageRoot: string | undefined;

    constructor(
        pokieVersion: string,
        merger: GamePackageMerging = new GamePackageMerger(pokieVersion),
        runCommand: PackageCommandRunning = runPackageCommand,
        validator: PokieGamePackageValidating = new PokieGamePackageValidator(),
        directoryNeedsConfirmation: (resolvedDir: string) => boolean = defaultDirectoryNeedsConfirmation,
        pokiePackageRoot?: string,
        hasInstalledDependencies: (resolvedDir: string) => boolean = (resolvedDir) => fs.existsSync(path.join(resolvedDir, "node_modules")),
    ) {
        this.merger = merger;
        this.runCommand = runCommand;
        this.validator = validator;
        this.directoryNeedsConfirmation = directoryNeedsConfirmation;
        this.pokiePackageRoot = pokiePackageRoot === undefined ? undefined : path.resolve(pokiePackageRoot);
        this.hasInstalledDependencies = hasInstalledDependencies;
    }

    public getName(): string {
        return "init";
    }

    public getDescription(): string {
        return (
            "Turn the current or given [directory] into a ready-to-run POKIE game package in place: patch " +
            "package.json, add the TypeScript config, README and editable source entry where missing, then " +
            "install dependencies, build and verify. Use --package-name/--game-id/--game-name/--version to " +
            "override the directory-derived defaults. It never asks game-design questions; use \"pokie create\" " +
            "and \"pokie build\" for those."
        );
    }

    public getCommanderCommand(): Command {
        return this.buildCommand();
    }

    public run(args: string[]): Promise<number> {
        let parsed: ParsedInitArgs;
        try {
            parsed = this.parseArgs(args);
        } catch (error) {
            if (isCommanderHelpDisplay(error)) {
                return Promise.resolve(0);
            }
            // Rethrown synchronously (never Promise.reject) -- parseArgs() itself always throws
            // synchronously, same as before --help existed, and this command's own contract (see
            // InitCommand.test.ts) expects run() to throw synchronously here too, not return a
            // rejected promise.
            throw error;
        }
        try {
            return this.runInit(parsed);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    // Builds the exact Commander tree parseArgs() itself parses argv with -- the same object graph both
    // getCommanderCommand() (for help-coverage introspection) and parseArgs() (for real parsing) use, so
    // the two can never drift apart. `resultRef` is written by the action; parseArgs() supplies its own
    // real box and reads it back once parsing resolves, while getCommanderCommand() never parses this
    // tree at all, so its own default box is never read.
    private buildCommand(resultRef: {value?: ParsedInitArgs} = {}): Command {
        return createCommanderCliCommand("init")
            .description(this.getDescription())
            .argument("[directory]", "directory to initialize in place (default: the current directory)")
            .argument("[excess...]", "rejected if present -- this command takes no further positionals")
            .option("--package-name <name>", "override the package.json \"name\" (default: derived from the directory)")
            .option("--game-id <id>", "override the game package id (default: derived from the directory)")
            .option("--game-name <name>", "override the game package name (default: derived from the directory)")
            .option("--version <version>", "override the initial package/game version (default: \"0.1.0\")")
            .option("--yes", "confirm merging into a non-empty directory that doesn't look like a POKIE package yet")
            .option("--no-install", "skip \"npm install\"; keeps an existing dependency tree (refuses before writing when none exists)")
            .option("--no-prepare", "scaffold files only -- skip installing dependencies, building, and verifying")
            .action(
                (
                    directory: string | null,
                    excess: string[],
                    options: {
                        packageName?: string;
                        gameId?: string;
                        gameName?: string;
                        version?: string;
                        yes?: boolean;
                        install: boolean;
                        prepare: boolean;
                    },
                ) => {
                    if (excess.length > 0) {
                        throw new Error(`Unexpected extra argument "${excess[0]}". ${USAGE}`);
                    }
                    resultRef.value = {
                        directory: directory ?? ".",
                        packageName: options.packageName,
                        gameId: options.gameId,
                        gameName: options.gameName,
                        version: options.version,
                        yes: options.yes ?? false,
                        install: options.install,
                        prepare: options.prepare,
                    };
                },
            );
    }

    private parseArgs(args: string[]): ParsedInitArgs {
        const resultRef: {value?: ParsedInitArgs} = {};
        const command = this.buildCommand(resultRef);

        try {
            command.parse(args, {from: "user"});
        } catch (error) {
            if (isCommanderHelpDisplay(error)) {
                throw error;
            }
            throw translateCommanderError(error, {
                unknownOption: (flag) => `Unknown option "${flag}". ${USAGE}`,
                optionMissingArgument: (flag) => {
                    if (flag === "--package-name" || flag === "--game-id" || flag === "--game-name" || flag === "--version") {
                        return `${flag} requires a value. ${USAGE}`;
                    }
                    return `Unknown option "${flag}". ${USAGE}`;
                },
            });
        }
        return resultRef.value!;
    }

    private async runInit(parsed: ParsedInitArgs): Promise<number> {
        const projectRoot = path.resolve(parsed.directory);

        if (fs.existsSync(projectRoot) && !fs.statSync(projectRoot).isDirectory()) {
            console.error(`"${projectRoot}" is not a directory. Choose a directory to initialize.`);
            return 1;
        }

        try {
            if (fs.lstatSync(projectRoot).isSymbolicLink() && !fs.existsSync(projectRoot)) {
                console.error(`"${projectRoot}" is a symbolic link to a missing target. Create the target or choose another directory.`);
                return 1;
            }
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
                throw error;
            }
        }

        const overrideProblem = validateOverrideValues(parsed);
        if (overrideProblem !== undefined) {
            console.error(overrideProblem);
            return 1;
        }

        const packageJsonProblem = describeExistingPackageJsonProblem(projectRoot);
        if (packageJsonProblem !== undefined) {
            console.error(packageJsonProblem);
            return 1;
        }

        if (this.directoryNeedsConfirmation(projectRoot) && !parsed.yes) {
            console.error(
                `"${projectRoot}" already has files in it and doesn't look like a POKIE package yet.\n` +
                    `Re-run with --yes to merge POKIE's package files into it -- existing files are only ever ` +
                    "added to, never overwritten.",
            );
            return 1;
        }

        // --no-install is a "keep the dependency tree I already have" promise, never a "create one"
        // promise. On a fresh directory there is nothing to keep, so preparation would always fail on
        // the first `npm run build` after this command had already written its scaffold. Refuse before
        // writing anything instead, and point at the two commands that can actually work.
        if (!parsed.install && parsed.prepare && !this.hasInstalledDependencies(projectRoot)) {
            console.error(
                `"${projectRoot}" has no installed dependency tree for --no-install to keep.\n` +
                    "Use --no-prepare to scaffold the files only, or run \"pokie init\" without --no-install to install " +
                    "and verify automatically.",
            );
            return 1;
        }

        const overrides: GamePackageMergeOverrides = {
            packageName: parsed.packageName,
            id: parsed.gameId,
            name: parsed.gameName,
            version: parsed.version,
        };
        let scaffold: ScaffoldResult;
        try {
            scaffold = this.merger.merge(projectRoot, overrides);
        } catch (error) {
            if (error instanceof SyntaxError) {
                const packageJsonPath = path.join(projectRoot, "package.json");
                console.error(
                    `"${packageJsonPath}" is not valid JSON: ${error.message}\n` +
                        `Fix its JSON syntax, then run "pokie init ${quoteShellArgument(projectRoot)}" again.`,
                );
                return 1;
            }
            throw error;
        }

        for (const file of scaffold.createdFiles) {
            console.log(`  created  ${file}`);
        }
        for (const file of scaffold.updatedFiles) {
            console.log(`  updated  ${file}`);
        }
        for (const file of scaffold.skippedFiles) {
            console.log(`  skipped  ${file} (already exists)`);
        }

        if (!parsed.prepare) {
            const quotedProjectRoot = quoteShellArgument(projectRoot);
            console.log(`\nGame package "${scaffold.info.name}" (id: "${scaffold.info.id}") scaffolded in "${projectRoot}".`);
            console.log(`Next: run "pokie init ${quotedProjectRoot}" again without --no-prepare to install and verify it automatically.`);
            if (this.pokiePackageRoot !== undefined) {
                console.log(`Or, to prepare it manually against this POKIE installation:`);
                console.log(`  npm install ${quoteShellArgument(this.pokiePackageRoot)}`);
                console.log(`  npm run build`);
            } else {
                console.log(`Or run "npm install" then "npm run build" in "${projectRoot}" once its @fromstan/pokie-core dependency is resolvable.`);
            }
            return 0;
        }

        const controller = new AbortController();
        const cancel = (): void => {
            if (!controller.signal.aborted) {
                console.log("Cancelling package preparation…");
                controller.abort(new RuntimePreparationCancelledError("Package preparation was cancelled."));
            }
        };
        // Keep handling interrupts until the runner has drained its owned process tree and the
        // local dependency wrapper has restored portable metadata, including repeated Ctrl+C.
        process.on("SIGINT", cancel);
        process.on("SIGTERM", cancel);
        try {
            if (parsed.install) {
                await this.runManagedCommand("dependencies", ["install"], projectRoot, controller.signal, extractNpmStderr);
            }
            try {
                await this.runManagedCommand("build", ["run", "build"], projectRoot, controller.signal);
            } catch (error) {
                if (!parsed.install && error instanceof GamePackagePreparationError && (/exited with 127\b/).test(error.message)) {
                    throw new GamePackagePreparationError(
                        "build",
                        `"npm run build" failed in "${projectRoot}" because its development dependencies are not installed. ` +
                            `--no-install keeps an existing dependency tree but cannot create one. Run "pokie init ${quoteShellArgument(projectRoot)}" ` +
                            `without --no-install, or install dependencies first, then retry.`,
                        error.details,
                    );
                }
                throw error;
            }
            await this.runVerifyPhase(projectRoot);
            controller.signal.throwIfAborted();

            this.printPrepared(scaffold, projectRoot);
            return 0;
        } catch (error) {
            if (controller.signal.aborted) {
                console.error(
                    `Package preparation was cancelled. The scaffold remains in "${projectRoot}"; ` +
                        `rerun "pokie init ${quoteShellArgument(projectRoot)}" to continue.`,
                );
                return 1;
            }
            throw error;
        } finally {
            process.off("SIGINT", cancel);
            process.off("SIGTERM", cancel);
        }
    }

    private async runManagedCommand(
        phase: GamePackagePreparationPhase,
        npmArgs: string[],
        projectRoot: string,
        signal: AbortSignal,
        extractDetails?: (error: unknown) => string | undefined,
    ): Promise<void> {
        const npmCommand = `npm ${npmArgs.join(" ")}`;
        try {
            signal.throwIfAborted();
            await this.runCommand("npm", npmArgs, projectRoot, {signal});
            signal.throwIfAborted();
        } catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            throw new GamePackagePreparationError(
                phase,
                `"${npmCommand}" failed in "${projectRoot}": ${detail}\n` +
                    `Run "${npmCommand}" manually in "${projectRoot}" to see the full output, fix the underlying ` +
                    `issue, then re-run "pokie init ${quoteShellArgument(projectRoot)}" to retry.`,
                extractDetails?.(error),
            );
        }
    }

    private async runVerifyPhase(projectRoot: string): Promise<void> {
        const report = await this.validator.validate(projectRoot);
        if (report.valid) {
            return;
        }

        const details = report.errors.map((issue) => `  - ${issue.code}: ${issue.message}`).join("\n");
        throw new GamePackagePreparationError(
            "verify",
            `Prepared package "${projectRoot}" is not a valid POKIE game:\n${details}\n` +
                `If this is a missing/stale build, run "npm run build" in "${projectRoot}" so "dist/index.js" ` +
                `matches the current source, then re-run "pokie init ${quoteShellArgument(projectRoot)}".`,
        );
    }

    private printPrepared(scaffold: ScaffoldResult, projectRoot: string): void {
        const quotedProjectRoot = quoteShellArgument(projectRoot);
        console.log(`\nGame package "${scaffold.info.name}" (id: "${scaffold.info.id}") prepared and verified in "${projectRoot}".`);
        console.log(`Starter math is a balanced five-line demo, not a production-certified model; tune it before real-money use.`);
        console.log(`Load it anywhere with: loadPokieGame(${JSON.stringify(projectRoot)}) from "@fromstan/pokie-core".`);
        console.log(`Studio opens this code-first package read-only; use a Game Blueprint when you want to edit math visually.`);
        console.log(`\nNext:`);
        console.log(`  pokie validate ${quotedProjectRoot}`);
        console.log(`  pokie sim ${quotedProjectRoot} --rounds 10000 --seed demo --out sim.json`);
        console.log(`  pokie dev ${quotedProjectRoot}`);
        console.log(`  npm start`);
        console.log(
            `\nIf "pokie" is not on PATH (for example when this command ran via npx), use the same commands as ` +
                `"npx @fromstan/pokie-cli <command>".`,
        );
    }
}
