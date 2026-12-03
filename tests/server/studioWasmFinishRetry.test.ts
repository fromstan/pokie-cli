import type {PokieWasmBrowserBuild} from "@fromstan/pokie-core";
import type {StudioJobService} from "../../server/jobs/StudioJobService.js";
import type {StudioJobView} from "../../server/jobs/StudioJobView.js";
import type {StudioRoundRecorder} from "../../server/runtime/StudioRoundRecorder.js";
import type {StudioContext} from "../../server/StudioContext.js";
import {StudioWasmBrowserService} from "../../server/wasm/StudioWasmBrowserService.js";

describe("Studio WASM finish retry", () => {
    it("does not cache the rejection from a finish that has not cleaned up its Worker", async () => {
        const context: StudioContext = {mode: "project", projectRoot: "/tmp/wasm-project"};
        const job = {
            id: "wasm-job",
            projectId: context.projectRoot,
            operation: "simulation",
            request: {rounds: 1},
            status: "running",
            createdAt: Date.now(),
        } as StudioJobView;
        const jobs = {
            get: jest.fn(() => job),
            signal: jest.fn(() => undefined),
            cancelled: jest.fn(() => ({...job, status: "cancelled"})),
        } as unknown as StudioJobService;
        const service = new StudioWasmBrowserService(jobs, {} as StudioRoundRecorder);
        const artifact = {
            projectRoot: context.projectRoot,
            generation: "generation-1",
            bytes: [],
            manifest: {artifact: {sha256: "sha256:artifact"}, capabilities: []},
        } as unknown as PokieWasmBrowserBuild;
        const lease = {
            job,
            owner: "owner-1",
            artifact,
            context,
            timer: undefined,
            completed: 0,
            settle: jest.fn(),
            drained: Promise.resolve(),
        };
        (service as unknown as {leases: Map<string, typeof lease>}).leases.set(job.id, lease);
        const binding = {owner: "owner-1", generation: "generation-1", artifactIdentity: "sha256:artifact"};

        await expect(
            service.handle("POST", `/api/project/wasm/jobs/${job.id}/finish`, {...binding, cleanup: false, status: "cancelled"}, context),
        ).rejects.toThrow(/Terminate the owned Worker/);

        await expect(
            service.handle("POST", `/api/project/wasm/jobs/${job.id}/finish`, {...binding, cleanup: true, status: "cancelled"}, context),
        ).resolves.toMatchObject({status: 200});
        expect(jobs.cancelled).toHaveBeenCalledTimes(1);
    });
});
