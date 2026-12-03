import type {ReplayDescriptor} from "@fromstan/pokie-core";

import {InMemoryStudioReplayRepository} from "../../server/replay/InMemoryStudioReplayRepository.js";
import {StudioReplayExecutionService} from "../../server/replay/StudioReplayExecutionService.js";
import type {StudioReplayJobRecord} from "../../server/replay/StudioReplayJobRecord.js";
import {canonicalStudioProjectIdentity} from "../../server/jobs/canonicalStudioProjectIdentity.js";

const descriptor = {
    sessionId: "replay-scope",
    game: {id: "replay-scope", name: "Replay Scope", version: "1.0.0"},
    seed: "s",
    round: 1,
    totalBet: 1,
    totalWin: 0,
} as unknown as ReplayDescriptor;

function record(id: string, projectRoot: string, status: StudioReplayJobRecord["status"], withDescriptor = false): StudioReplayJobRecord {
    return {
        id,
        projectRoot: canonicalStudioProjectIdentity(projectRoot),
        status,
        round: 1,
        seed: "s",
        startedAt: 1,
        completedRounds: status === "completed" ? 1 : 0,
        durationMs: 1,
        abortController: new AbortController(),
        ...(withDescriptor ? {descriptor, game: descriptor.game, completedAt: 2} : {}),
    };
}

describe("Studio replay downloads keep project boundaries", () => {
    const projectA = "/tmp/studio-replay-download-a";
    const projectB = "/tmp/studio-replay-download-b";

    function serviceWith(...records: StudioReplayJobRecord[]): StudioReplayExecutionService {
        const repository = new InMemoryStudioReplayRepository();
        for (const item of records) repository.save(item);
        return new StudioReplayExecutionService(repository);
    }

    it("keeps a completed replay downloadable by its unguessable id after switching projects", () => {
        expect(serviceWith(record("completed", projectA, "completed", true)).getDownload("completed", projectB))
            .toEqual({status: "ok", descriptor});
    });

    it("does not reveal another project's running or cancelled replay through the download route", () => {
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
