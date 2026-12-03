import fs from "fs";
import os from "os";
import path from "path";
import type {ServerResponse} from "http";

import type {StudioBlueprintService} from "../../server/blueprint/StudioBlueprintService.js";
import type {StudioHomeService} from "../../server/home/StudioHomeService.js";
import {InMemoryStudioProjectRegistry} from "../../server/InMemoryStudioProjectRegistry.js";
import {FileStudioJobRepository} from "../../server/jobs/FileStudioJobRepository.js";
import {StudioJobService} from "../../server/jobs/StudioJobService.js";
import {StudioPreferencesService} from "../../server/preferences/StudioPreferencesService.js";
import {StudioProjectRegistrationService} from "../../server/StudioProjectRegistrationService.js";
import {StudioServer} from "../../server/StudioServer.js";

function response(): ServerResponse {
    return {writeHead: jest.fn(), end: jest.fn()} as unknown as ServerResponse;
}

function statusOf(res: ServerResponse): number {
    return (res.writeHead as jest.Mock).mock.calls.at(-1)?.[0];
}

describe("Studio project job route lifecycle", () => {
    let directory: string;
    let projectRoot: string;
    let jobs: StudioJobService;
    let dismiss: (method: string, res: ServerResponse, id: string, action: "cancel" | "recover" | "dismiss" | undefined) => Promise<void>;

    beforeEach(() => {
        directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-job-route-"));
        projectRoot = path.join(directory, "project");
        jobs = new StudioJobService(new FileStudioJobRepository(path.join(directory, "jobs")));
        const server = new StudioServer({
            pokieVersion: "test",
            studioRoot: path.join(directory, "studio"),
            initialContext: {mode: "project", projectRoot},
            homeService: {} as StudioHomeService,
            blueprintService: {} as StudioBlueprintService,
            jobService: jobs,
            preferencesService: new StudioPreferencesService(),
            projectRegistrationService: new StudioProjectRegistrationService(new InMemoryStudioProjectRegistry()),
        });
        dismiss = (server as unknown as {
            handleCommonJob: (method: string, res: ServerResponse, id: string, action: "cancel" | "recover" | "dismiss" | undefined) => Promise<void>;
        }).handleCommonJob.bind(server);
    });

    afterEach(() => {
        fs.rmSync(directory, {recursive: true, force: true});
    });

    it("returns 404 when dismissing an unknown job id", async () => {
        const res = response();
        await dismiss("POST", res, "missing-job", "dismiss");
        expect(statusOf(res)).toBe(404);
    });

    it("keeps the 409 conflict for a real active job", async () => {
        const started = jobs.start({
            projectId: projectRoot,
            operation: "simulation",
            request: {rounds: 10},
            conflictKey: `simulation:${projectRoot}`,
        });
        expect(started.status).toBe("created");
        if (started.status !== "created") return;

        const res = response();
        await dismiss("POST", res, started.job.id, "dismiss");
        expect(statusOf(res)).toBe(409);
        expect(jobs.get(projectRoot, started.job.id)?.status).not.toBeUndefined();
    });
});
