import fs from "fs";
import os from "os";
import path from "path";
import {OptimizeCommand} from "../../../cli/commands/OptimizeCommand.js";
import {ProjectTargetResolver, jsonHash, projectRevision} from "@fromstan/pokie-core";
import type {ProjectOptimizationService} from "@fromstan/pokie-core";

const request = {
    targets: [{metric: "rtp", unit: "ratio", value: 0.9, tolerance: {kind: "absolute", value: 0.01}}],
    policy: {
        strategy: "exact-finite-v1",
        seed: "optimize-apply-test",
        budget: 1,
        maxOutcomes: 1000,
        mode: "base",
        stake: 1,
        scope: "paid-entry",
        tunables: [{path: "/paytable/A/3", values: [1]}],
        locks: [],
    },
};

describe("OptimizeCommand progress", () => {
    let directory: string;
    let logSpy: jest.SpyInstance;
    let errorSpy: jest.SpyInstance;

    beforeEach(() => {
        directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-optimize-progress-"));
        logSpy = jest.spyOn(console, "log").mockImplementation(() => undefined);
        errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    });

    afterEach(() => {
        fs.rmSync(directory, {recursive: true, force: true});
        logSpy.mockRestore();
        errorSpy.mockRestore();
    });

    it("shows a plan and human progress on stderr by default", async () => {
        const blueprintFile = path.join(directory, "game.blueprint.json");
        fs.writeFileSync(blueprintFile, JSON.stringify({
            info: {id: "progress-slot", name: "Progress Slot", version: "0.1.0"},
            reels: 3,
            rows: 2,
            symbols: ["A", "B", "C"],
            paytable: {A: {"3": 5}, B: {"3": 3}, C: {"3": 1}},
            reelStrips: [["A", "B", "C"], ["A", "B", "C"], ["A", "B", "C"]],
            availableBets: [1],
        }, null, 2));
        const policyFile = path.join(directory, "policy.json");
        fs.writeFileSync(policyFile, JSON.stringify({
            ...request,
            policy: {...request.policy, budget: 2, tunables: [{path: "/paytable/A/3", values: [1, 2]}]},
        }, null, 2));

        const evidence = {
            version: 1 as const,
            sourceRevision: "sha256:test",
            adapter: "blueprint:v1",
            strategy: "exact-finite-v1" as const,
            request,
            domainSize: "2",
            evaluated: 1,
            rejected: 0,
            consumedWork: 1,
            exhaustive: false,
            numericRepresentation: "IEEE-754 binary64 moments; native integer weights preserved" as const,
            evaluations: [],
            phase: "search" as const,
            work: {stage: "Generating outcomes", current: "10", total: "10", unit: "outcomes"},
        };
        const service = {
            optimize: jest.fn((_project, _request, options) => {
                options?.onProgress?.(evidence);
                return Promise.resolve({status: "infeasible", diagnostics: [], evidence});
            }),
        } as unknown as ProjectOptimizationService;

        const exitCode = await new OptimizeCommand(service).run([blueprintFile, "--policy", policyFile]);

        expect(exitCode).toBe(2);
        const printed = errorSpy.mock.calls.map((call) => call[0]).join("\n");
        expect(printed).toContain("Optimize plan: exact-finite-v1");
        expect(printed).toContain("2 candidate(s) at most");
        expect(printed).toContain("Optimize: 1/2 candidate(s) measured");
        expect(printed).toContain("remaining");
        expect(printed).not.toContain("Optimize warning");
    });

    it("rejects an occupied --out before starting the search", async () => {
        const blueprintFile = path.join(directory, "game.blueprint.json");
        fs.writeFileSync(blueprintFile, JSON.stringify({
            info: {id: "output-slot", name: "Output Slot", version: "0.1.0"},
            reels: 3, rows: 2, symbols: ["A", "B", "C"],
            paytable: {A: {"3": 5}, B: {"3": 3}, C: {"3": 1}},
            reelStrips: [["A", "B", "C"], ["A", "B", "C"], ["A", "B", "C"]],
            availableBets: [1],
        }));
        const policyFile = path.join(directory, "policy.json");
        fs.writeFileSync(policyFile, JSON.stringify(request));
        const output = path.join(directory, "existing.json");
        fs.writeFileSync(output, "sentinel");
        const service = {optimize: jest.fn()} as unknown as ProjectOptimizationService;

        expect(await new OptimizeCommand(service).run([blueprintFile, "--policy", policyFile, "--out", output])).toBe(3);
        expect(service.optimize).not.toHaveBeenCalled();
        expect(fs.readFileSync(output, "utf8")).toBe("sentinel");
    });

    it("rejects an output folder that does not exist before starting the search", async () => {
        const blueprintFile = path.join(directory, "game.blueprint.json");
        fs.writeFileSync(blueprintFile, JSON.stringify({
            info: {id: "output-slot", name: "Output Slot", version: "0.1.0"},
            reels: 3, rows: 2, symbols: ["A", "B", "C"],
            paytable: {A: {"3": 5}, B: {"3": 3}, C: {"3": 1}},
            reelStrips: [["A", "B", "C"], ["A", "B", "C"], ["A", "B", "C"]],
            availableBets: [1],
        }));
        const policyFile = path.join(directory, "policy.json");
        fs.writeFileSync(policyFile, JSON.stringify(request));
        const service = {optimize: jest.fn()} as unknown as ProjectOptimizationService;

        expect(await new OptimizeCommand(service).run([
            blueprintFile, "--policy", policyFile, "--out", path.join(directory, "missing", "candidate.json"),
        ])).toBe(3);
        expect(service.optimize).not.toHaveBeenCalled();
    });

    it("leaves the authored source unchanged when apply selects the existing value", async () => {
        const blueprintFile = path.join(directory, "noop.blueprint.json");
        fs.writeFileSync(blueprintFile, JSON.stringify({
            info: {id: "noop-slot", name: "Noop Slot", version: "0.1.0"},
            reels: 3, rows: 2, symbols: ["A", "B", "C"],
            paytable: {A: {"3": 5}, B: {"3": 3}, C: {"3": 1}},
            reelStrips: [["A", "B", "C"], ["A", "B", "C"], ["A", "B", "C"]],
            availableBets: [1],
        }));
        const before = fs.readFileSync(blueprintFile);
        const project = await new ProjectTargetResolver().resolve(blueprintFile, {readConfigurationProvenance: false});
        if (project === undefined) throw new Error("Expected a resolved Blueprint project.");
        const sourceRevision = projectRevision(project);
        const requestRevision = jsonHash(request);
        const candidate = {
            path: blueprintFile,
            type: "blueprint" as const,
            revision: "sha256:candidate",
            sourcePath: project.rootPath,
            sourceRevision,
            requestRevision,
        };
        const evidence = {
            version: 1 as const,
            sourceRevision,
            adapter: "blueprint:v1",
            strategy: "exact-finite-v1" as const,
            request,
            domainSize: "1",
            evaluated: 1,
            rejected: 0,
            consumedWork: 1,
            exhaustive: true,
            numericRepresentation: "IEEE-754 binary64 moments; native integer weights preserved" as const,
            evaluations: [],
            diff: [{path: "/paytable/A/3", before: 5, after: 5}],
            definitionDiff: {status: "identical" as const, scope: "declared-effective-model" as const, changes: []},
        };
        const reviewFile = path.join(directory, "review.json");
        fs.writeFileSync(reviewFile, JSON.stringify({
            status: "success",
            evidence,
            review: {sourcePath: project.rootPath, sourceRevision, candidateRevision: candidate.revision, requestRevision},
        }));
        const service = {
            optimize: jest.fn(() => Promise.resolve({status: "success", diagnostics: [], evidence, candidate})),
            apply: jest.fn(),
            discard: jest.fn(() => Promise.resolve()),
        } as unknown as ProjectOptimizationService;

        expect(await new OptimizeCommand(service).run([blueprintFile, "--apply", reviewFile])).toBe(0);
        expect(service["apply"]).not.toHaveBeenCalled();
        expect(fs.readFileSync(blueprintFile)).toEqual(before);
        expect(JSON.parse(logSpy.mock.calls[0][0]).diagnostics).toEqual(expect.arrayContaining([
            expect.objectContaining({path: "apply", message: expect.stringContaining("authored source was left unchanged")}),
        ]));
    });

    it("keeps stderr machine-readable with --progress", async () => {
        const blueprintFile = path.join(directory, "game.blueprint.json");
        fs.writeFileSync(blueprintFile, JSON.stringify({
            info: {id: "progress-slot", name: "Progress Slot", version: "0.1.0"},
            reels: 3,
            rows: 2,
            symbols: ["A", "B", "C"],
            paytable: {A: {"3": 5}, B: {"3": 3}, C: {"3": 1}},
            reelStrips: [["A", "B", "C"], ["A", "B", "C"], ["A", "B", "C"]],
            availableBets: [1],
        }, null, 2));
        const policyFile = path.join(directory, "policy.json");
        fs.writeFileSync(policyFile, JSON.stringify(request, null, 2));
        const evidence = {
            version: 1 as const,
            sourceRevision: "sha256:test",
            adapter: "blueprint:v1",
            strategy: "exact-finite-v1" as const,
            request,
            domainSize: "1",
            evaluated: 0,
            rejected: 0,
            consumedWork: 0,
            exhaustive: false,
            numericRepresentation: "IEEE-754 binary64 moments; native integer weights preserved" as const,
            evaluations: [],
        };
        const service = {
            optimize: jest.fn((_project, _request, options) => {
                options?.onProgress?.(evidence);
                return Promise.resolve({status: "infeasible", diagnostics: [], evidence});
            }),
        } as unknown as ProjectOptimizationService;

        await new OptimizeCommand(service).run([blueprintFile, "--policy", policyFile, "--progress"]);

        const lines = errorSpy.mock.calls.map((call) => String(call[0]));
        expect(lines).toHaveLength(1);
        expect(JSON.parse(lines[0]!)).toMatchObject({type: "progress", evidence: {domainSize: "1"}});
    });
});

describe("OptimizeCommand --apply", () => {
    let directory: string;
    let logSpy: jest.SpyInstance;

    beforeEach(() => {
        directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-optimize-apply-"));
        logSpy = jest.spyOn(console, "log").mockImplementation(() => undefined);
    });

    afterEach(() => {
        fs.rmSync(directory, {recursive: true, force: true});
        logSpy.mockRestore();
    });

    it("turns a missing option value into a friendly invalid-request diagnostic", async () => {
        const exitCode = await new OptimizeCommand().run(["source.blueprint.json", "--policy"]);

        const result = JSON.parse(logSpy.mock.calls[0][0]);
        expect(exitCode).toBe(3);
        expect(result.status).toBe("invalid");
        expect(result.diagnostics).toEqual([
            expect.objectContaining({path: "policy", message: expect.stringContaining("--policy requires a value")}),
        ]);
    });

    it("turns an unknown option into a friendly invalid-request diagnostic", async () => {
        const exitCode = await new OptimizeCommand().run(["source.blueprint.json", "--bogus"]);

        const result = JSON.parse(logSpy.mock.calls[0][0]);
        expect(exitCode).toBe(3);
        expect(result.status).toBe("invalid");
        expect(result.diagnostics).toEqual([
            expect.objectContaining({path: "bogus", message: expect.stringContaining('Unknown option "--bogus"')}),
        ]);
    });

    it("reuses evidence.request from a reviewed optimize output when --policy is omitted", async () => {
        const reviewFile = path.join(directory, "review.json");
        fs.writeFileSync(reviewFile, JSON.stringify({status: "success", evidence: {request}, review: {}}));

        const exitCode = await new OptimizeCommand().run([path.join(directory, "missing.blueprint.json"), "--apply", reviewFile, "--format", "json"]);

        const result = JSON.parse(logSpy.mock.calls[0][0]);
        expect(exitCode).toBe(4);
        expect(result.status).toBe("unsupported");
        expect(JSON.stringify(result)).not.toContain("--policy is required");
    });

    it("asks for --policy when the review file has no embedded request", async () => {
        const reviewFile = path.join(directory, "review.json");
        fs.writeFileSync(reviewFile, JSON.stringify({review: {}}));

        const exitCode = await new OptimizeCommand().run([path.join(directory, "missing.blueprint.json"), "--apply", reviewFile, "--format", "json"]);

        const result = JSON.parse(logSpy.mock.calls[0][0]);
        expect(exitCode).toBe(3);
        expect(result.diagnostics).toEqual(expect.arrayContaining([expect.objectContaining({path: "policy", message: expect.stringContaining("--policy is required")})]));
    });
});
