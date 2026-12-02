import fs from "fs";
import os from "os";
import path from "path";
import {OutcomeSourceCommand} from "../../../cli/commands/OutcomeSourceCommand.js";
import type {OutcomeSourceProjectAnalyzing} from "@fromstan/pokie-core";
import type {OutcomeSourceSampleResult} from "@fromstan/pokie-core";
import {PROJECT_TYPE_CAPABILITIES} from "@fromstan/pokie-core";

describe("OutcomeSourceCommand sample mode default", () => {
    let directory: string;
    let logSpy: jest.SpyInstance;

    beforeEach(() => {
        directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-sample-default-mode-"));
        fs.writeFileSync(path.join(directory, "index.json"), JSON.stringify({modes: [{modeName: "base"}]}));
        logSpy = jest.spyOn(console, "log").mockImplementation(() => undefined);
    });

    afterEach(() => {
        fs.rmSync(directory, {recursive: true, force: true});
        logSpy.mockRestore();
    });

    it("explains that a game package is not an outcome source instead of asking for --mode", async () => {
        const command = new OutcomeSourceCommand(
            {resolve: () => Promise.resolve({type: "tsPackage", rootPath: directory, capabilities: PROJECT_TYPE_CAPABILITIES.tsPackage, provenance: "test"})} as never,
            {analyze: jest.fn()} as unknown as OutcomeSourceProjectAnalyzing,
            jest.fn() as never,
        );

        const error = await command.run(["sample", directory, "--seed", "demo"]).catch((cause: unknown) => cause);
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).not.toContain("--mode is required");
        expect((error as Error).message).toMatch(/outcome|sample/i);
    });

    it("uses the sole declared mode when --mode is omitted", async () => {
        const sample = jest.fn<Promise<OutcomeSourceSampleResult<string>>, [unknown, string, unknown]>(() => {
            throw new Error("sample reached");
        });
        const command = new OutcomeSourceCommand(
            {resolve: () => Promise.resolve({type: "outcomeLibrary", rootPath: directory, capabilities: [], provenance: "test"})} as never,
            {analyze: jest.fn()} as unknown as OutcomeSourceProjectAnalyzing,
            sample as never,
        );

        await expect(command.run(["sample", directory, "--seed", "demo"])).rejects.toThrow("sample reached");
        expect(sample).toHaveBeenCalledTimes(1);
        expect(sample.mock.calls[0][1]).toBe("base");
    });

    it("still refuses to guess when several modes are declared", async () => {
        fs.writeFileSync(path.join(directory, "index.json"), JSON.stringify({modes: [{modeName: "base"}, {modeName: "ante"}]}));
        const sample = jest.fn();
        const command = new OutcomeSourceCommand(
            {resolve: () => Promise.resolve({type: "outcomeLibrary", rootPath: directory, capabilities: [], provenance: "test"})} as never,
            {analyze: jest.fn()} as unknown as OutcomeSourceProjectAnalyzing,
            sample as never,
        );

        await expect(command.run(["sample", directory, "--seed", "demo"])).rejects.toThrow(/--mode is required.*Available modes/);
        expect(sample).not.toHaveBeenCalled();
    });

    it("keeps an explicit --mode selection", async () => {
        fs.writeFileSync(path.join(directory, "index.json"), JSON.stringify({modes: [{modeName: "base"}, {modeName: "ante"}]}));
        const sample = jest.fn<Promise<OutcomeSourceSampleResult<string>>, [unknown, string, unknown]>(() => {
            throw new Error("sample reached");
        });
        const command = new OutcomeSourceCommand(
            {resolve: () => Promise.resolve({type: "outcomeLibrary", rootPath: directory, capabilities: [], provenance: "test"})} as never,
            {analyze: jest.fn()} as unknown as OutcomeSourceProjectAnalyzing,
            sample as never,
        );

        await expect(command.run(["sample", directory, "--mode", "ante", "--seed", "demo"])).rejects.toThrow("sample reached");
        expect(sample.mock.calls[0][1]).toBe("ante");
    });
});
