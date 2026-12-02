import type {SimulationReport} from "@fromstan/pokie-core";

import {InMemoryStudioSimulationRepository} from "../../server/simulation/InMemoryStudioSimulationRepository.js";
import type {StudioSimulationJobRecord} from "../../server/simulation/StudioSimulationJobRecord.js";
import {StudioSimulationService} from "../../server/simulation/StudioSimulationService.js";
import {canonicalStudioProjectIdentity} from "../../server/jobs/canonicalStudioProjectIdentity.js";

const report: SimulationReport = {
    schemaVersion: 1,
    game: {id: "download-scope", name: "Download Scope", version: "1.0.0"},
    requestedRounds: 10,
    rounds: 10,
    seed: "s",
    totalBet: 10,
    totalWin: 9,
    rtp: 0.9,
    hitFrequency: 0.3,
    maxWin: 5,
    durationMs: 1,
    spinsPerSecond: 10000,
    warnings: [],
    recommendations: [],
};

function record(id: string, projectRoot: string, status: StudioSimulationJobRecord["status"], withReport = false): StudioSimulationJobRecord {
    return {
        id,
        projectRoot: canonicalStudioProjectIdentity(projectRoot),
        status,
        rounds: 10,
        workers: 1,
        startedAt: 1,
        roundsCompleted: status === "completed" ? 10 : 3,
        durationMs: 1,
        abortController: new AbortController(),
        ...(withReport ? {report, completedAt: 2} : {}),
    };
}

describe("Studio simulation report downloads keep project boundaries", () => {
    const projectA = "/tmp/studio-simulation-download-a";
    const projectB = "/tmp/studio-simulation-download-b";

    function serviceWith(...records: StudioSimulationJobRecord[]): StudioSimulationService {
        const repository = new InMemoryStudioSimulationRepository();
        for (const item of records) repository.save(item);
        return new StudioSimulationService(repository);
    }

    it("keeps a completed report downloadable by its unguessable id after switching projects", () => {
        const service = serviceWith(record("completed", projectA, "completed", true));

        const result = service.getDownload("completed", projectB);

        expect(result.status).toBe("ok");
        if (result.status === "ok") {
            expect(result.projectRoot).toBe(canonicalStudioProjectIdentity(projectA));
            expect(result.report).toEqual(report);
        }
    });

    it("does not reveal another project's running or cancelled job through the download route", () => {
        const service = serviceWith(
            record("running", projectA, "running"),
            record("cancelled", projectA, "cancelled"),
        );

        expect(service.getDownload("running", projectB)).toEqual({status: "not-found"});
        expect(service.getDownload("cancelled", projectB)).toEqual({status: "not-found"});
        expect(service.getDownload("running")).toEqual({status: "not-ready", jobStatus: "running"});
        expect(service.getDownload("cancelled", projectA)).toEqual({status: "not-ready", jobStatus: "cancelled"});
    });

    it("still reports an unknown id as not found", () => {
        expect(serviceWith().getDownload("unknown", projectA)).toEqual({status: "not-found"});
    });
});
