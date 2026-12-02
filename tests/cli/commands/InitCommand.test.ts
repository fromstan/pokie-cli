import fs from "fs";
import os from "os";
import path from "path";
import {
    PokieGamePackageValidating,
    PokieGamePackageValidationReport,
    GamePackageMergeConflictError,
    GamePackageMergeOverrides,
    GamePackageMerger,
    GamePackageMerging,
    GamePackagePreparationError,
    PackageCommandResult,
    PackageCommandRunning,
    ScaffoldResult,
    withLocalPokieInstall,
} from "@fromstan/pokie-core";
import {defaultDirectoryNeedsConfirmation, InitCommand} from "../../../cli/commands/InitCommand.js";

const manifest = {id: "sample-slot", name: "Sample Slot", version: "0.1.0"};
const scaffoldResult: ScaffoldResult = {
    projectRoot: "/tmp/sample-slot",
    info: manifest,
    createdFiles: ["package.json", "tsconfig.json", "README.md", "src/index.ts"],
    updatedFiles: [],
    skippedFiles: [],
};
const validReport: PokieGamePackageValidationReport = {
    packageRoot: scaffoldResult.projectRoot,
    valid: true,
    game: manifest,
    errors: [],
    warnings: [],
    suggestions: [],
};

// Echoes back whatever projectRoot InitCommand actually resolved and passed in -- matching the real
// GamePackageMerger's own contract (its ScaffoldResult.projectRoot is always exactly its `projectRoot`
// argument) -- rather than a fixed fake path a caller could mismatch against the directory under test.
function createStubMerger(
    result: Omit<ScaffoldResult, "projectRoot"> = scaffoldResult,
): GamePackageMerging & {calledWith?: {projectRoot: string; overrides?: GamePackageMergeOverrides}} {
    return {
        merge(projectRoot: string, overrides?: GamePackageMergeOverrides) {
            this.calledWith = {projectRoot, overrides};
            return {...result, projectRoot};
        },
    };
}

function createRecordingRunCommand(): PackageCommandRunning & {calls: string[][]} {
    const calls: string[][] = [];
    const fn = ((_command: string, args: string[], _cwd: string): Promise<PackageCommandResult> => {
        calls.push(args);
        return Promise.resolve({stdout: "", stderr: ""});
    }) as PackageCommandRunning & {calls: string[][]};
    fn.calls = calls;
    return fn;
}

function createStubValidator(report: PokieGamePackageValidationReport = validReport): PokieGamePackageValidating & {calledWith?: string} {
    return {
        validate(packageRoot: string) {
            this.calledWith = packageRoot;
            return Promise.resolve(report);
        },
    };
}

function createCommand(
    merger = createStubMerger(),
    runCommand: PackageCommandRunning = createRecordingRunCommand(),
    validator = createStubValidator(),
    directoryNeedsConfirmation: (resolvedDir: string) => boolean = () => false,
    pokiePackageRoot?: string,
    hasInstalledDependencies: (resolvedDir: string) => boolean = () => true,
) {
    const command = new InitCommand("1.3.0", merger, runCommand, validator, directoryNeedsConfirmation, pokiePackageRoot, hasInstalledDependencies);
    return {command, merger, runCommand, validator};
}

describe("InitCommand", () => {
    let logSpy: jest.SpyInstance;
    let errorSpy: jest.SpyInstance;
    let interruptListeners: ReturnType<typeof process.rawListeners>;
    let terminationListeners: ReturnType<typeof process.rawListeners>;

    beforeEach(() => {
        interruptListeners = process.rawListeners("SIGINT");
        terminationListeners = process.rawListeners("SIGTERM");
        logSpy = jest.spyOn(console, "log").mockImplementation(() => undefined);
        errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    });

    afterEach(() => {
        logSpy.mockRestore();
        errorSpy.mockRestore();
        expect(process.rawListeners("SIGINT")).toEqual(interruptListeners);
        expect(process.rawListeners("SIGTERM")).toEqual(terminationListeners);
    });

    it("has the expected name and description", () => {
        const {command} = createCommand();

        expect(command.getName()).toBe("init");
        expect(command.getDescription().length).toBeGreaterThan(0);
    });

    it("describes itself as fully non-interactive -- never launching a wizard", () => {
        const {command} = createCommand();

        expect(command.getDescription().toLowerCase()).not.toContain("wizard");
        expect(command.getDescription().toLowerCase()).toContain("never asks game-design questions");
    });

    describe("default directory", () => {
        it("merges into process.cwd() when no directory is given, then installs, builds, and verifies", async () => {
            const {command, merger, runCommand} = createCommand();

            const exitCode = await command.run([]);

            expect(exitCode).toBe(0);
            expect(merger.calledWith?.projectRoot).toBe(process.cwd());
            expect((runCommand as ReturnType<typeof createRecordingRunCommand>).calls).toEqual([["install"], ["run", "build"]]);

            const printed = logSpy.mock.calls.map((call) => call[0]).join("\n");
            expect(printed).toContain("created  package.json");
            expect(printed).toContain(`prepared and verified in "${process.cwd()}"`);
            expect(printed).toContain("balanced five-line demo");
            expect(printed).toContain(`loadPokieGame("${process.cwd()}")`);
            expect(printed).toContain("Studio opens this code-first package read-only");
            expect(printed).toContain("npm start");
            // A plain "pokie" command is what the documented global-install flow puts on PATH; the
            // removed "npx --no-install pokie" required a local CLI dependency that init never adds.
            expect(printed).toContain("pokie validate");
            expect(printed).toContain("npx @fromstan/pokie-cli <command>");
            expect(printed).not.toContain("npx --no-install");
        });
    });

    describe("with an explicit directory and override flags", () => {
        it("forwards --package-name/--game-id/--game-name/--version to the merger as overrides", async () => {
            const {command, merger} = createCommand();

            await command.run([
                "some-dir",
                "--package-name",
                "custom-pkg",
                "--game-id",
                "custom-id",
                "--game-name",
                "Custom Name",
                "--version",
                "2.0.0",
            ]);

            expect(merger.calledWith?.overrides).toEqual({
                packageName: "custom-pkg",
                id: "custom-id",
                name: "Custom Name",
                version: "2.0.0",
            });
        });

        it("rejects an invalid --package-name before merging", async () => {
            const {command, merger} = createCommand();

            const exitCode = await command.run(["some-dir", "--package-name", "Bad Name!"]);

            expect(exitCode).toBe(1);
            expect(merger.calledWith).toBeUndefined();
            expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("not a valid npm package name"));
        });

        it("rejects an invalid --version before merging", async () => {
            const {command, merger} = createCommand();

            const exitCode = await command.run(["some-dir", "--version", "nope"]);

            expect(exitCode).toBe(1);
            expect(merger.calledWith).toBeUndefined();
            expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("not a valid semantic version"));
        });

        it("accepts a scoped package name and a semver prerelease version", async () => {
            const {command, merger} = createCommand();

            const exitCode = await command.run([
                "some-dir",
                "--package-name",
                "@scope/my-game",
                "--version",
                "1.2.3-beta.1",
                "--no-install",
            ]);

            expect(exitCode).toBe(0);
            expect(merger.calledWith?.overrides).toEqual({
                packageName: "@scope/my-game",
                id: undefined,
                name: undefined,
                version: "1.2.3-beta.1",
            });
        });

        it("turns a malformed existing package.json into an actionable error without writing", async () => {
            const merger = createStubMerger();
            merger.merge = () => {
                throw new SyntaxError("Unexpected token 'b', \"{bad\" is not valid JSON");
            };
            const {command} = createCommand(merger);

            const exitCode = await command.run(["some-dir", "--no-prepare"]);

            expect(exitCode).toBe(1);
            expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("is not valid JSON"));
        });

        it("rejects a directory named package.json without trying to read it", async () => {
            const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-init-pkg-dir-"));
            fs.mkdirSync(path.join(directory, "package.json"));
            const {command, merger} = createCommand();

            try {
                const exitCode = await command.run([directory, "--yes", "--no-prepare"]);

                expect(exitCode).toBe(1);
                expect(merger.calledWith).toBeUndefined();
                expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("is not a regular file"));
            } finally {
                fs.rmSync(directory, {recursive: true, force: true});
            }
        });

        it.each(["null", "[]"])("rejects a non-object package.json (%s) before merging", async (contents) => {
            const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-init-shape-"));
            fs.writeFileSync(path.join(directory, "package.json"), contents);
            const {command, merger} = createCommand();

            try {
                const exitCode = await command.run([directory, "--yes", "--no-prepare"]);

                expect(exitCode).toBe(1);
                expect(merger.calledWith).toBeUndefined();
                expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("must contain a JSON object"));
            } finally {
                fs.rmSync(directory, {recursive: true, force: true});
            }
        });

        it.each([
            ['{"name":123}', '"name" field: expected a string'],
            ['{"version":5}', '"version" field: expected a string'],
            ['{"scripts":"build"}', '"scripts" field: expected an object'],
            ['{"pokie":[]}', '"pokie" field: expected an object'],
        ])("rejects wrong package.json field types (%s)", async (contents, expected) => {
            const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-init-field-"));
            fs.writeFileSync(path.join(directory, "package.json"), contents);
            const {command, merger} = createCommand();

            try {
                const exitCode = await command.run([directory, "--yes", "--no-prepare"]);

                expect(exitCode).toBe(1);
                expect(merger.calledWith).toBeUndefined();
                expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining(expected));
            } finally {
                fs.rmSync(directory, {recursive: true, force: true});
            }
        });

        it("resolves a relative directory against process.cwd() before merging", async () => {
            const {command, merger} = createCommand();

            await command.run(["some-dir"]);

            expect(merger.calledWith?.projectRoot).toBe(path.resolve("some-dir"));
        });

        it("accepts a directory whose name contains a space", async () => {
            const {command, merger} = createCommand();

            const exitCode = await command.run(["my game dir"]);

            expect(exitCode).toBe(0);
            expect(merger.calledWith?.projectRoot).toBe(path.resolve("my game dir"));
        });
    });

    it("restores a generic project when verification fails", async () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-init-rollback-"));
        const packageJsonPath = path.join(directory, "package.json");
        const sourcePath = path.join(directory, "src", "index.ts");
        const originalPackage = JSON.stringify({name: "generic-app", version: "1.0.0"});
        fs.writeFileSync(packageJsonPath, originalPackage);
        fs.mkdirSync(path.join(directory, "src"));
        fs.writeFileSync(sourcePath, 'export function hello(): string { return "hello"; }\n');
        const runner: PackageCommandRunning = (_command, args, cwd) => {
            if (args[0] === "run") {
                fs.mkdirSync(path.join(cwd, "dist"));
                fs.writeFileSync(path.join(cwd, "dist", "index.js"), "compiled\n");
            }
            return Promise.resolve({stdout: "", stderr: ""});
        };
        const invalidValidator = {
            validate: () => Promise.resolve({
                packageRoot: directory,
                valid: false,
                game: manifest,
                errors: [{code: "pokie-game-missing-contract-methods", severity: "error", message: "not a POKIE game"}],
                warnings: [],
                suggestions: [],
            }),
        } as unknown as PokieGamePackageValidating;
        const command = new InitCommand("1.3.0", new GamePackageMerger("1.3.0"), runner, invalidValidator, () => false, undefined, () => true);
        const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);

        try {
            await expect(command.run([directory, "--yes"])).rejects.toThrow(/not a valid POKIE game/);
            expect(fs.readFileSync(packageJsonPath, "utf-8")).toBe(originalPackage);
            expect(fs.readFileSync(sourcePath, "utf-8")).toContain("export function hello");
            expect(fs.existsSync(path.join(directory, "tsconfig.json"))).toBe(false);
            expect(fs.existsSync(path.join(directory, "README.md"))).toBe(false);
            expect(fs.existsSync(path.join(directory, "dist"))).toBe(false);
            expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("restored the pre-init package.json"));
        } finally {
            errorSpy.mockRestore();
            fs.rmSync(directory, {recursive: true, force: true});
        }
    });

    it("keeps a fresh scaffold when verification fails so it can be fixed", async () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-init-fresh-failure-"));
        const runner: PackageCommandRunning = () => Promise.resolve({stdout: "", stderr: ""});
        const invalidValidator = {
            validate: () => Promise.resolve({
                packageRoot: directory,
                valid: false,
                game: manifest,
                errors: [{code: "pokie-game-missing-contract-methods", severity: "error", message: "not a POKIE game"}],
                warnings: [],
                suggestions: [],
            }),
        } as unknown as PokieGamePackageValidating;
        const command = new InitCommand("1.3.0", new GamePackageMerger("1.3.0"), runner, invalidValidator, () => false, undefined, () => true);
        const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);

        try {
            await expect(command.run([directory, "--yes"])).rejects.toThrow(/not a valid POKIE game/);
            expect(fs.existsSync(path.join(directory, "package.json"))).toBe(true);
            expect(fs.existsSync(path.join(directory, "tsconfig.json"))).toBe(true);
            expect(fs.existsSync(path.join(directory, "src", "index.ts"))).toBe(true);
            expect(errorSpy).not.toHaveBeenCalledWith(expect.stringContaining("restored the pre-init package.json"));
        } finally {
            errorSpy.mockRestore();
            fs.rmSync(directory, {recursive: true, force: true});
        }
    });

    it("creates a .gitignore for generated dependency and build trees", async () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-init-gitignore-"));
        const {command} = createCommand();

        try {
            expect(await command.run([directory, "--no-prepare"])).toBe(0);
            expect(fs.readFileSync(path.join(directory, ".gitignore"), "utf-8")).toBe("node_modules/\ndist/\n");
        } finally {
            fs.rmSync(directory, {recursive: true, force: true});
        }
    });

    it("does not overwrite an existing .gitignore", async () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-init-gitignore-existing-"));
        fs.writeFileSync(path.join(directory, ".gitignore"), "custom\n");
        const {command} = createCommand();

        try {
            expect(await command.run([directory, "--no-prepare"])).toBe(0);
            expect(fs.readFileSync(path.join(directory, ".gitignore"), "utf-8")).toBe("custom\n");
        } finally {
            fs.rmSync(directory, {recursive: true, force: true});
        }
    });

    it("does not follow a dangling .gitignore symlink", async () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-init-gitignore-link-"));
        const externalDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-init-gitignore-target-"));
        const target = path.join(externalDirectory, "outside-ignore");
        const link = path.join(directory, ".gitignore");
        fs.symlinkSync(target, link);
        const {command} = createCommand();

        try {
            expect(await command.run([directory, "--no-prepare"])).toBe(0);
            expect(fs.lstatSync(link).isSymbolicLink()).toBe(true);
            expect(fs.existsSync(target)).toBe(false);
        } finally {
            fs.rmSync(directory, {recursive: true, force: true});
            fs.rmSync(externalDirectory, {recursive: true, force: true});
        }
    });

    it("warns when an existing project declares a non-npm package manager", async () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-init-package-manager-"));
        fs.writeFileSync(path.join(directory, "package.json"), JSON.stringify({name: "pnpm-app", version: "1.0.0", packageManager: "pnpm@9.15.0"}));
        const {command} = createCommand();
        const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);

        try {
            expect(await command.run([directory])).toBe(0);
            expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('declares packageManager "pnpm@9.15.0"'));
            expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("pokie init prepares with npm"));
        } finally {
            errorSpy.mockRestore();
            fs.rmSync(directory, {recursive: true, force: true});
        }
    });

    describe("option parsing", () => {
        it.each(["--package-name", "--game-id", "--game-name", "--version"])(
            "rejects an explicitly empty value for %s instead of falling back to a default",
            async (flag) => {
                const {command, merger} = createCommand();
                const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);

                try {
                    expect(await command.run(["project", flag, ""])).toBe(1);
                    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining(`${flag} requires a non-empty value.`));
                    expect(merger.calledWith).toBeUndefined();
                } finally {
                    errorSpy.mockRestore();
                }
            },
        );

        it.each(["--package-name", "--game-id", "--game-name", "--version"])(
            "reports a missing value for %s instead of calling it an unknown option",
            async (flag) => {
                const {command, merger} = createCommand();

                await expect(Promise.resolve().then(() => command.run([flag]))).rejects.toThrow(`${flag} requires a value.`);
                expect(merger.calledWith).toBeUndefined();
            },
        );
    });

    describe("the --yes confirmation guard", () => {
        it("refuses a non-empty, not-yet-POKIE directory without --yes, and never merges", async () => {
            const {command, merger} = createCommand(undefined, undefined, undefined, () => true);

            const exitCode = await command.run(["existing-project"]);

            expect(exitCode).toBe(1);
            expect(merger.calledWith).toBeUndefined();
            expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("--yes"));
        });

        it("proceeds once --yes is given, even when the directory needs confirmation", async () => {
            const {command, merger} = createCommand(undefined, undefined, undefined, () => true);

            const exitCode = await command.run(["existing-project", "--yes"]);

            expect(exitCode).toBe(0);
            expect(merger.calledWith).toBeDefined();
        });

        it("never needs --yes for an empty or not-yet-existing directory", () => {
            const doesNotExist = "/tmp/pokie-init-command-test-does-not-exist-xyz";
            expect(defaultDirectoryNeedsConfirmation(doesNotExist)).toBe(false);
        });

        it("rejects a broken symlink target with a clear message", async () => {
            const root = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-init-broken-link-"));
            const link = path.join(root, "project");
            fs.symlinkSync(path.join(root, "missing"), link);
            const {command, merger} = createCommand();

            try {
                expect(await command.run([link, "--yes"])).toBe(1);
                expect(merger.calledWith).toBeUndefined();
                expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("symbolic link to a missing target"));
            } finally {
                fs.rmSync(root, {recursive: true, force: true});
            }
        });

        it("rejects a file passed as the target directory without attempting a merge", async () => {
            const filePath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pokie-init-target-file-")), "not-a-directory");
            fs.writeFileSync(filePath, "existing file\n");
            const {command, merger} = createCommand();

            try {
                expect(await command.run([filePath, "--yes"])).toBe(1);
                expect(merger.calledWith).toBeUndefined();
                expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("is not a directory"));
            } finally {
                fs.rmSync(path.dirname(filePath), {recursive: true, force: true});
            }
        });
    });

    describe("--no-install", () => {
        it("skips 'npm install' but still builds and verifies", async () => {
            const {command, runCommand, validator} = createCommand();

            const exitCode = await command.run(["some-dir", "--no-install"]);

            expect(exitCode).toBe(0);
            expect((runCommand as ReturnType<typeof createRecordingRunCommand>).calls).toEqual([["run", "build"]]);
            expect(validator.calledWith).toBe(path.resolve("some-dir"));
        });

        it("refuses before writing when there is no installed tree for --no-install to keep", async () => {
            const {command, merger, runCommand} = createCommand(undefined, undefined, undefined, undefined, undefined, () => false);

            const exitCode = await command.run(["some-dir", "--no-install"]);

            expect(exitCode).toBe(1);
            expect(merger.calledWith).toBeUndefined();
            expect((runCommand as ReturnType<typeof createRecordingRunCommand>).calls).toEqual([]);
            expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("no installed dependency tree"));
            expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("--no-prepare"));
        });
    });

    describe("--no-prepare", () => {
        it("scaffolds in place and stops -- never installs, builds, or verifies", async () => {
            const runCommand = jest.fn(() => {
                throw new Error("must not be called");
            }) as unknown as PackageCommandRunning;
            const validator: PokieGamePackageValidating = {
                validate: () => {
                    throw new Error("must not be called");
                },
            };
            const {command} = createCommand(undefined, runCommand, validator);

            const exitCode = await command.run(["some-dir", "--no-prepare"]);

            expect(exitCode).toBe(0);
            const printed = logSpy.mock.calls.map((call) => call[0]).join("\n");
            expect(printed).toContain("scaffolded in");
            expect(printed).toContain("again without --no-prepare");
            expect(printed).toContain("npm run build");
        });

        it("uses the running POKIE installation in its manual next-step command", async () => {
            const {command} = createCommand(undefined, undefined, undefined, undefined, "/opt/pokie checkout");
            const exitCode = await command.run(["some-dir", "--no-prepare"]);

            expect(exitCode).toBe(0);
            const printed = logSpy.mock.calls.map((call) => call[0]).join("\n");
            expect(printed).toContain("npm install '/opt/pokie checkout'");
        });
    });

    describe("preparation cancellation", () => {
        it("uses one live signal for install and build", async () => {
            const signals: Array<AbortSignal | undefined> = [];
            const runCommand: PackageCommandRunning = (_command, _args, _cwd, options) => {
                signals.push(options?.signal);
                return Promise.resolve({stdout: "", stderr: ""});
            };
            const {command} = createCommand(undefined, runCommand);

            expect(await command.run(["some-dir"])).toBe(0);
            expect(signals).toHaveLength(2);
            expect(signals[0]).toBeInstanceOf(AbortSignal);
            expect(signals[0]).toBe(signals[1]);
            expect(signals[0]?.aborted).toBe(false);
        });

        it.each(["SIGINT", "SIGTERM"] as const)("cancels a --no-install build on %s and retries with a fresh signal", async signalName => {
            const signals: AbortSignal[] = [];
            const runCommand: PackageCommandRunning = (_command, _args, _cwd, options) => {
                const signal = options!.signal!;
                signals.push(signal);
                if (signals.length === 1) process.emit(signalName);
                // Even an injected runner returning success after cancellation must not reach verify.
                return Promise.resolve({stdout: "", stderr: ""});
            };
            const {command, validator} = createCommand(undefined, runCommand);

            expect(await command.run(["some-dir", "--no-install"])).toBe(1);
            expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("Package preparation was cancelled"));
            expect(validator.calledWith).toBeUndefined();
            expect(logSpy.mock.calls.flat().join("\n")).not.toContain("prepared and verified");
            expect(await command.run(["some-dir", "--no-install"])).toBe(0);
            expect(signals.map(signal => signal.aborted)).toEqual([true, false]);
            expect(signals[0]).not.toBe(signals[1]);
        });

        it("waits for verification but suppresses success if interrupted during it", async () => {
            const validator = createStubValidator();
            validator.validate = () => {
                process.emit("SIGINT");
                return Promise.resolve(validReport);
            };
            const {command} = createCommand(undefined, undefined, validator);

            expect(await command.run(["some-dir"])).toBe(1);
            expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("Package preparation was cancelled"));
            expect(logSpy.mock.calls.flat().join("\n")).not.toContain("prepared and verified");
        });
    });

    // Every other test in this file injects a fully fake runCommand, so it never proves anything about
    // the real package.json rewrite production wires in (registerCliCommands.ts's
    // withLocalPokieInstall(pokiePackageRoot)) -- only that InitCommand calls its injected runCommand
    // with the right args. This exercises that real rewrite against a real, on-disk package.json,
    // proving both halves of the local-install contract at once: the "npm install" InitCommand actually runs
    // sees a local `file:` resolution (so it never needs the registry for a possibly-unpublished
    // "pokie"), while the package.json left behind once "pokie init" succeeds carries none of that --
    // just the portable version range the scaffold originally had.
    describe("real package.json rewrite via withLocalPokieInstall", () => {
        let projectRoot: string;

        beforeEach(() => {
            projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-init-real-install-test-"));
            fs.writeFileSync(path.join(projectRoot, "package.json"), JSON.stringify({name: "sample-slot", dependencies: {"@fromstan/pokie-core": "^1.3.0"}}, null, 4));
        });

        afterEach(() => {
            fs.rmSync(projectRoot, {recursive: true, force: true});
        });

        it("resolves 'npm install' locally against pokiePackageRoot while it runs, but leaves package.json with the portable pokie range once init succeeds", async () => {
            const packageJsonDuringInstall: string[] = [];
            const base: PackageCommandRunning = (_command, args, cwd) => {
                if (args[0] === "install") {
                    packageJsonDuringInstall.push(fs.readFileSync(path.join(cwd, "package.json"), "utf-8"));
                }
                return Promise.resolve({stdout: "", stderr: ""});
            };
            const runCommand = withLocalPokieInstall("/opt/pokie-checkout", base);
            const {command} = createCommand(createStubMerger(), runCommand);

            const exitCode = await command.run([projectRoot]);

            expect(exitCode).toBe(0);
            expect(packageJsonDuringInstall).toHaveLength(1);
            expect((JSON.parse(packageJsonDuringInstall[0]) as {dependencies: {"@fromstan/pokie-core": string}}).dependencies["@fromstan/pokie-core"]).toBe("file:/opt/pokie-checkout");

            const persisted = JSON.parse(fs.readFileSync(path.join(projectRoot, "package.json"), "utf-8")) as {dependencies: {"@fromstan/pokie-core": string}};
            expect(persisted.dependencies["@fromstan/pokie-core"]).toBe("^1.3.0");
        });

        it("still restores the portable range even when 'npm install' itself fails, so a retried 'pokie init' re-derives the local override fresh rather than depending on a stale rewrite surviving the failure", async () => {
            const base: PackageCommandRunning = () => Promise.reject(new Error("network unreachable"));
            const runCommand = withLocalPokieInstall("/opt/pokie-checkout", base);
            const {command} = createCommand(createStubMerger(), runCommand);

            await expect(command.run([projectRoot])).rejects.toMatchObject({phase: "dependencies"});

            const persisted = JSON.parse(fs.readFileSync(path.join(projectRoot, "package.json"), "utf-8")) as {dependencies: {"@fromstan/pokie-core": string}};
            expect(persisted.dependencies["@fromstan/pokie-core"]).toBe("^1.3.0");
        });
    });

    describe("failures", () => {
        it("rejects with a GamePackagePreparationError when 'npm install' fails", async () => {
            const runCommand: PackageCommandRunning = () => Promise.reject(new Error("network unreachable"));
            const {command} = createCommand(undefined, runCommand);

            await expect(command.run(["some-dir"])).rejects.toMatchObject({phase: "dependencies"});
        });

        it("carries a failed 'npm install's raw stderr as 'details', without leaking it into the primary message -- same convention BlueprintPreparationError uses", async () => {
            const runCommand: PackageCommandRunning = () =>
                Promise.reject(
                    Object.assign(new Error("Command failed: npm install"), {
                        stderr: "npm ERR! simulated failure resolving \"pokie\"",
                    }),
                );
            const {command} = createCommand(undefined, runCommand);

            let caught: unknown;
            try {
                await command.run(["some-dir"]);
            } catch (error) {
                caught = error;
            }

            expect(caught).toBeInstanceOf(GamePackagePreparationError);
            const preparationError = caught as GamePackagePreparationError;
            expect(preparationError.phase).toBe("dependencies");
            expect(preparationError.message).not.toContain("npm ERR!");
            expect(preparationError.details).toBe("npm ERR! simulated failure resolving \"pokie\"");
        });

        it("never sets 'details' on a 'npm run build' failure -- only 'npm install' failures carry npm stderr", async () => {
            const runCommand: PackageCommandRunning = (_command, args) =>
                args[0] === "run"
                    ? Promise.reject(Object.assign(new Error("tsc failed"), {stderr: "npm ERR! tsc failed"}))
                    : Promise.resolve({stdout: "", stderr: ""});
            const {command} = createCommand(undefined, runCommand);

            let caught: unknown;
            try {
                await command.run(["some-dir"]);
            } catch (error) {
                caught = error;
            }

            expect((caught as GamePackagePreparationError).phase).toBe("build");
            expect((caught as GamePackagePreparationError).details).toBeUndefined();
        });

        it("rejects with a GamePackagePreparationError when 'npm run build' fails", async () => {
            const runCommand: PackageCommandRunning = (_command, args) =>
                args[0] === "run" ? Promise.reject(new Error("tsc failed")) : Promise.resolve({stdout: "", stderr: ""});
            const {command} = createCommand(undefined, runCommand);

            await expect(command.run(["some-dir"])).rejects.toMatchObject({phase: "build"});
        });

        it("turns a --no-install exit 127 into an actionable install message", async () => {
            const runCommand: PackageCommandRunning = (_command, args) =>
                args[0] === "run" ? Promise.reject(new Error("npm run build exited with 127")) : Promise.resolve({stdout: "", stderr: ""});
            const {command} = createCommand(undefined, runCommand);

            await expect(command.run(["some-dir", "--no-install"])).rejects.toThrow(/development dependencies are not installed/);
            await expect(command.run(["some-dir", "--no-install"])).rejects.toThrow(/without --no-install/);
        });

        it("rejects with a GamePackagePreparationError (phase 'verify') and reports issues when verification fails", async () => {
            const invalidReport: PokieGamePackageValidationReport = {
                ...validReport,
                valid: false,
                errors: [{code: "package-not-loadable", severity: "error", message: "dist/index.js is missing"}],
            };
            const {command} = createCommand(undefined, undefined, createStubValidator(invalidReport));

            const rejection = command.run(["some-dir"]);
            await expect(rejection).rejects.toMatchObject({phase: "verify"});
            await expect(rejection).rejects.toThrow(/dist\/index\.js is missing/);
        });

        it("is retryable: a failed build followed by a successful re-run reports success", async () => {
            let buildAttempts = 0;
            const runCommand: PackageCommandRunning = (_command, args) => {
                if (args[0] === "run") {
                    buildAttempts += 1;
                    if (buildAttempts === 1) {
                        return Promise.reject(new Error("tsc failed"));
                    }
                }
                return Promise.resolve({stdout: "", stderr: ""});
            };
            const {command} = createCommand(undefined, runCommand);

            await expect(command.run(["some-dir"])).rejects.toMatchObject({phase: "build"});
            const secondExitCode = await command.run(["some-dir"]);

            expect(secondExitCode).toBe(0);
            expect(buildAttempts).toBe(2);
        });

        it("throws GamePackagePreparationError instances (not a bare Error)", async () => {
            const runCommand: PackageCommandRunning = () => Promise.reject(new Error("boom"));
            const {command} = createCommand(undefined, runCommand);

            let caught: unknown;
            try {
                await command.run(["some-dir"]);
            } catch (error) {
                caught = error;
            }
            expect(caught).toBeInstanceOf(GamePackagePreparationError);
        });

        it("propagates a GamePackageMergeConflictError from the merger untouched -- never installs/builds and never swallows it", async () => {
            const conflictError = new GamePackageMergeConflictError("/tmp/some-dir", [
                {field: "main", existingValue: '"./lib/custom.js"', requiredValue: '"./dist/index.js"'},
            ]);
            const merger: GamePackageMerging = {
                merge() {
                    throw conflictError;
                },
            };
            const runCommand = jest.fn(() => {
                throw new Error("must not be called");
            }) as unknown as PackageCommandRunning;
            const {command} = createCommand(merger, runCommand);

            await expect(command.run(["some-dir"])).rejects.toBe(conflictError);
        });
    });

    describe("usage errors", () => {
        it("throws a descriptive error for an unknown option", () => {
            const {command} = createCommand();

            expect(() => command.run(["some-dir", "--bogus"])).toThrow(/Unknown option "--bogus"/);
        });

        it("throws a descriptive error for an unexpected extra positional argument", () => {
            const {command} = createCommand();

            expect(() => command.run(["dir-one", "dir-two"])).toThrow(/Unexpected extra argument "dir-two"/);
        });
    });
});

describe("defaultDirectoryNeedsConfirmation", () => {
    let dir: string;

    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-init-confirmation-test-"));
    });

    afterEach(() => {
        fs.rmSync(dir, {recursive: true, force: true});
    });

    it("is false for a directory that doesn't exist yet", () => {
        expect(defaultDirectoryNeedsConfirmation(path.join(dir, "not-created"))).toBe(false);
    });

    it("is false for an empty existing directory", () => {
        expect(defaultDirectoryNeedsConfirmation(dir)).toBe(false);
    });

    it("is true for a non-empty directory with no package.json at all", () => {
        fs.writeFileSync(path.join(dir, "notes.txt"), "hello");
        expect(defaultDirectoryNeedsConfirmation(dir)).toBe(true);
    });

    it("is true for an existing npm project whose package.json has no pokie dependency yet", () => {
        fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({name: "other-project", dependencies: {leftpad: "^1.0.0"}}));
        expect(defaultDirectoryNeedsConfirmation(dir)).toBe(true);
    });

    it("is true for an existing npm project that merely depends on pokie as a library, with no compatible pokie.entry", () => {
        fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({name: "my-game", dependencies: {"@fromstan/pokie-core": "^1.3.0"}}));
        expect(defaultDirectoryNeedsConfirmation(dir)).toBe(true);
    });

    it("is false once package.json already carries the pokie.entry this command's own merge writes (a prior/partial run of this same tool)", () => {
        fs.writeFileSync(
            path.join(dir, "package.json"),
            JSON.stringify({
                name: "my-game",
                main: "./dist/index.js",
                dependencies: {"@fromstan/pokie-core": "^1.3.0"},
                pokie: {entry: "./dist/index.js"},
            }),
        );
        expect(defaultDirectoryNeedsConfirmation(dir)).toBe(false);
    });
});
