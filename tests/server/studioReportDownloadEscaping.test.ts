import fs from "fs";
import os from "os";
import path from "path";
import type {ServerResponse} from "http";
import type {SimulationReport} from "@fromstan/pokie-core";

import type {StudioBlueprintService} from "../../server/blueprint/StudioBlueprintService.js";
import {FileStudioJobRepository} from "../../server/jobs/FileStudioJobRepository.js";
import {StudioJobService} from "../../server/jobs/StudioJobService.js";
import {InMemoryStudioProjectRegistry} from "../../server/InMemoryStudioProjectRegistry.js";
import {StudioPreferencesService} from "../../server/preferences/StudioPreferencesService.js";
import {StudioProjectRegistrationService} from "../../server/StudioProjectRegistrationService.js";
import {StudioServer} from "../../server/StudioServer.js";
import type {StudioHomeService} from "../../server/home/StudioHomeService.js";
import type {StudioSimulationService} from "../../server/simulation/StudioSimulationService.js";

const report: SimulationReport = {
    schemaVersion: 1,
    game: {id: "sample-slot", name: "Sample Slot", version: "0.1.0"},
    requestedRounds: 1000,
    rounds: 1000,
    seed: "demo",
    totalBet: 1000,
    totalWin: 950,
    rtp: 0.95,
    hitFrequency: 0.24,
    maxWin: 120,
    durationMs: 12,
    spinsPerSecond: 83333,
    warnings: [],
    recommendations: [],
};

describe("Studio simulation report downloads", () => {
    let directory: string;

    beforeEach(() => {
        directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-studio-report-download-"));
    });

    afterEach(() => {
        fs.rmSync(directory, {recursive: true, force: true});
    });

    it("escapes authored raw HTML in downloaded Markdown while preserving blockquotes", async () => {
        const simulationService = {
            attachJobService: () => undefined,
            getDownload: () => ({
                status: "ok",
                projectRoot: path.join(directory, "another-project"),
                report: {...report, game: {...report.game, name: "<img src=x onerror=alert(1)>"}},
            }),
        } as unknown as StudioSimulationService;
        const server = new StudioServer({
            pokieVersion: "2.0.6",
            studioRoot: path.join(directory, "studio"),
            initialContext: {mode: "project", projectRoot: path.join(directory, "project")},
            homeService: {} as StudioHomeService,
            blueprintService: {} as StudioBlueprintService,
            simulationService,
            jobService: new StudioJobService(new FileStudioJobRepository(path.join(directory, "jobs"))),
            preferencesService: new StudioPreferencesService(),
            projectRegistrationService: new StudioProjectRegistrationService(new InMemoryStudioProjectRegistry()),
        });
        const res = {
            writeHead: jest.fn(),
            end: jest.fn(),
        } as unknown as ServerResponse;
        const handleDownloadReport = (server as unknown as {
            handleDownloadReport: (response: ServerResponse, id: string, url: URL) => Promise<void>;
        }).handleDownloadReport.bind(server);

        await handleDownloadReport(res, "simulation-1", new URL("http://studio.local/api/project/reports/simulation-1/download?format=markdown"));

        expect((res.writeHead as jest.Mock).mock.calls[0][0]).toBe(200);
        const body = (res.end as jest.Mock).mock.calls[0][0] as string;
        expect(body).toContain("# Simulation Report: &lt;img src=x onerror=alert(1)&gt;");
        expect(body).toContain("> **At a glance:**");
        expect(body).not.toContain("<img");
        expect(body).not.toContain("&gt; **At a glance:**");
    });
});
