import fs from "fs";
import os from "os";
import path from "path";
import type {ServerResponse} from "http";

import type {StudioBlueprintService} from "../../server/blueprint/StudioBlueprintService.js";
import {FileStudioJobRepository} from "../../server/jobs/FileStudioJobRepository.js";
import {StudioJobService} from "../../server/jobs/StudioJobService.js";
import {InMemoryStudioProjectRegistry} from "../../server/InMemoryStudioProjectRegistry.js";
import {StudioPreferencesService} from "../../server/preferences/StudioPreferencesService.js";
import {StudioProjectRegistrationService} from "../../server/StudioProjectRegistrationService.js";
import {StudioServer} from "../../server/StudioServer.js";
import type {StudioHomeService} from "../../server/home/StudioHomeService.js";

describe("Studio exact math on outcome sources", () => {
    let directory: string;

    beforeEach(() => {
        directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-studio-exact-source-"));
    });

    afterEach(() => {
        fs.rmSync(directory, {recursive: true, force: true});
    });

    it("reports that an outcome source already carries its own exact analysis instead of leaking an open-Studio diagnostic", async () => {
        const projectRoot = path.join(directory, "library");
        const exactMathService = {get: jest.fn()};
        const server = new StudioServer({
            pokieVersion: "2.0.6",
            studioRoot: path.join(directory, "studio"),
            initialContext: {mode: "project", projectRoot},
            homeService: {} as StudioHomeService,
            blueprintService: {} as StudioBlueprintService,
            exactMathService: exactMathService as never,
            jobService: new StudioJobService(new FileStudioJobRepository(path.join(directory, "jobs"))),
            preferencesService: new StudioPreferencesService(),
            projectRegistrationService: new StudioProjectRegistrationService(new InMemoryStudioProjectRegistry()),
        });
        (server as unknown as {projectDashboard: unknown}).projectDashboard = {
            status: "outcome-source",
            projectRoot,
            project: {type: "outcomeLibrary", rootPath: projectRoot, capabilities: [], provenance: "test"},
            report: {},
        };
        const res = {
            writeHead: jest.fn(),
            end: jest.fn(),
        } as unknown as ServerResponse;

        await (server as unknown as {handleExactMath: (response: ServerResponse) => Promise<void>}).handleExactMath(res);

        const body = JSON.parse((res.end as jest.Mock).mock.calls[0][0]) as {status: string; message: string};
        expect(body.status).toBe("error");
        expect(body.message).toContain("already supplied by this outcome library");
        expect(body.message).not.toContain("cannot open POKIE Studio");
        expect(exactMathService.get).not.toHaveBeenCalled();
    });
});
