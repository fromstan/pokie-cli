import type {GameBlueprint, GameBlueprintValidating, ProjectResolving} from "@fromstan/pokie-core";
import fs from "fs";
import os from "os";
import path from "path";
import {EditCommand} from "../../../cli/commands/EditCommand.js";
import type {PromptAdapting} from "../../../cli/wizard/PromptAdapting.js";

const blueprint: GameBlueprint = {
    info: {id: "edit-fixture", name: "Edit Fixture", version: "0.1.0"},
    reels: 3,
    rows: 3,
    symbols: ["A", "K", "Q"],
    paytable: {A: {3: 5}},
};

function promptWith(answer: string | null): PromptAdapting & {questions: string[]; closed: boolean} {
    const prompt = {
        questions: [] as string[],
        closed: false,
        ask(question: string): Promise<string | null> {
            prompt.questions.push(question);
            return Promise.resolve(answer);
        },
        close(): void {
            prompt.closed = true;
        },
    };
    return prompt;
}

function createCommand(overrides: {
    interactive: boolean;
    prompt?: PromptAdapting;
    writeFile?: (filePath: string, contents: string) => Promise<void>;
    wizardRun?: () => Promise<{blueprint: GameBlueprint; outDir: string} | null>;
}) {
    const prompt = overrides.prompt ?? promptWith("y");
    let wizardCalls = 0;
    const command = new EditCommand(
        () => blueprint,
        {validate: () => []} as unknown as GameBlueprintValidating,
        {resolve: () => Promise.resolve(undefined)} as ProjectResolving,
        overrides.writeFile ?? (() => Promise.resolve()),
        () => ({
            run: () => {
                wizardCalls++;
                return overrides.wizardRun?.() ?? Promise.resolve({blueprint, outDir: "ignored.json"});
            },
        }),
        () => prompt,
        () => overrides.interactive,
    );
    return {command, prompt, wizardCalls: () => wizardCalls};
}

describe("EditCommand", () => {
    let logSpy: jest.SpyInstance;
    let errorSpy: jest.SpyInstance;

    beforeEach(() => {
        logSpy = jest.spyOn(console, "log").mockImplementation(() => undefined);
        errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    });

    afterEach(() => {
        logSpy.mockRestore();
        errorSpy.mockRestore();
    });

    it("keeps the guidance path when stdin is neither a terminal nor piped answers", async () => {
        const {command, wizardCalls} = createCommand({interactive: false});

        expect(await command.run(["sample.blueprint.json"])).toBe(1);
        expect(wizardCalls()).toBe(0);
        expect(errorSpy.mock.calls.flat().join("\n")).toContain("interactive terminal or piped/scripted answers");
    });

    it("runs the wizard and writes the confirmed result when answers are interactive or piped", async () => {
        const prompt = promptWith("y");
        const writes: Array<{filePath: string; contents: string}> = [];
        const {command, wizardCalls} = createCommand({
            interactive: true,
            prompt,
            writeFile: (filePath, contents) => {
                writes.push({filePath, contents});
                return Promise.resolve();
            },
        });

        expect(await command.run(["sample.blueprint.json", "--out", "edited.blueprint.json"])).toBe(0);
        expect(wizardCalls()).toBe(1);
        expect(writes).toHaveLength(1);
        expect(writes[0].filePath).toBe("edited.blueprint.json");
        expect(JSON.parse(writes[0].contents)).toMatchObject({info: {id: "edit-fixture"}});
        expect(prompt.questions).toEqual(["Save this blueprint? [Y/n]: "]);
        expect(prompt.closed).toBe(true);
    });

    it("warns when the edited metadata is not npm-safe", async () => {
        const {command} = createCommand({
            interactive: true,
            prompt: promptWith("y"),
            wizardRun: () => Promise.resolve({
                blueprint: {...blueprint, info: {...blueprint.info, id: "Bad ID", version: "not-semver"}},
                outDir: "edited.blueprint.json",
            }),
        });

        expect(await command.run(["sample.blueprint.json", "--out", "edited.blueprint.json"])).toBe(0);
        expect(logSpy.mock.calls.flat().join("\n")).toContain("warning  package-metadata");
    });

    it("refuses an existing explicit --out before running the wizard", async () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-edit-existing-out-"));
        const output = path.join(directory, "existing.blueprint.json");
        fs.writeFileSync(output, "sentinel");
        const {command, wizardCalls} = createCommand({interactive: true, prompt: promptWith("y")});

        try {
            await expect(command.run(["sample.blueprint.json", "--out", output])).rejects.toThrow(
                `Cannot write the edited Blueprint to "${output}" because that destination already exists.`,
            );
            expect(fs.readFileSync(output, "utf8")).toBe("sentinel");
            expect(wizardCalls()).toBe(0);
        } finally {
            fs.rmSync(directory, {recursive: true, force: true});
        }
    });

    it("validates an explicit --out before running the wizard", async () => {
        const {command, wizardCalls} = createCommand({interactive: true, prompt: promptWith("y")});

        await expect(command.run(["sample.blueprint.json", "--out", "missing/edited.json"])).rejects.toThrow(
            'Cannot write the edited Blueprint to "missing/edited.json" because its folder "missing" does not exist',
        );
        expect(wizardCalls()).toBe(0);
    });

    it("names a missing --out folder instead of leaking the atomic writer's ENOENT", async () => {
        const writeFile = jest.fn(() => Promise.resolve());
        const {command} = createCommand({interactive: true, prompt: promptWith("y"), writeFile});

        await expect(command.run(["sample.blueprint.json", "--out", "missing/edited.json"])).rejects.toThrow(
            'Cannot write the edited Blueprint to "missing/edited.json" because its folder "missing" does not exist',
        );
        expect(writeFile).not.toHaveBeenCalled();
    });

    it("refuses to save an in-place edit over a symbolic link", async () => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-edit-symlink-"));
        const target = path.join(root, "real.blueprint.json");
        const link = path.join(root, "link.blueprint.json");
        fs.writeFileSync(target, "{}");
        fs.symlinkSync(target, link);
        const {command, wizardCalls} = createCommand({interactive: true, prompt: promptWith("y")});

        try {
            await expect(command.run([link])).rejects.toThrow(`"${link}" is a symbolic link.`);
            expect(fs.lstatSync(link).isSymbolicLink()).toBe(true);
            expect(fs.readFileSync(target, "utf8")).toBe("{}");
            expect(wizardCalls()).toBe(0);
        } finally {
            fs.rmSync(root, {recursive: true, force: true});
        }
    });

    it("does not write when the final confirmation is declined", async () => {
        const {command} = createCommand({interactive: true, prompt: promptWith("n")});

        expect(await command.run(["sample.blueprint.json"])).toBe(1);
        expect(logSpy.mock.calls.flat().join("\n")).toContain("Edit cancelled.");
    });

    it("preserves the original bytes and indentation for a no-op save", async () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-edit-noop-"));
        const sourcePath = path.join(directory, "source.blueprint.json");
        const original = `{\n  "info": {\n    "id": "edit-fixture",\n    "name": "Edit Fixture",\n    "version": "0.1.0"\n  },\n  "reels": 3,\n  "rows": 3,\n  "symbols": ["A", "K", "Q"],\n  "paytable": {"A": {"3": 5}}\n}\n`;
        fs.writeFileSync(sourcePath, original);
        const writes: Array<{filePath: string; contents: string}> = [];
        const {command} = createCommand({
            interactive: true,
            prompt: promptWith("y"),
            writeFile: (filePath, contents) => {
                writes.push({filePath, contents});
                return Promise.resolve();
            },
        });

        try {
            expect(await command.run([sourcePath])).toBe(0);
            expect(writes).toHaveLength(1);
            expect(writes[0].contents).toBe(original);
        } finally {
            fs.rmSync(directory, {recursive: true, force: true});
        }
    });
});
