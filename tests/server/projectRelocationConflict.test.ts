import fs from "fs";
import os from "os";
import path from "path";

import {InMemoryStudioProjectRegistry} from "../../server/InMemoryStudioProjectRegistry.js";
import {StudioProjectRegistrationService} from "../../server/StudioProjectRegistrationService.js";

describe("Studio project relocation conflicts", () => {
    let directory: string;
    let projectA: string;
    let projectB: string;
    let projectC: string;

    beforeEach(() => {
        directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-project-relocate-"));
        projectA = path.join(directory, "project-a");
        projectB = path.join(directory, "project-b");
        projectC = path.join(directory, "project-c");
        for (const project of [projectA, projectB, projectC]) fs.mkdirSync(project);
    });

    afterEach(() => {
        fs.rmSync(directory, {recursive: true, force: true});
    });

    function service(): {registration: StudioProjectRegistrationService; registry: InMemoryStudioProjectRegistry} {
        const registry = new InMemoryStudioProjectRegistry();
        const resolveProject = {
            resolve: async (location: string) => ({type: "tsPackage", rootPath: path.resolve(location), capabilities: [], provenance: "test"}),
        };
        return {registration: new StudioProjectRegistrationService(registry, resolveProject as never), registry};
    }

    function entry(location: string, name: string) {
        return {location, name, type: "tsPackage" as const, capabilities: [], origin: "external" as const, lastOpenedAt: new Date(0).toISOString()};
    }

    it("refuses to relocate over a different registered project and keeps both entries", async () => {
        const {registration, registry} = service();
        await registry.upsert(entry(projectA, "Project A"));
        await registry.upsert(entry(projectB, "Project B"));

        const result = await registration.relocate(projectA, projectB);

        expect(result).toEqual(expect.objectContaining({status: "conflict", path: projectB, entry: expect.objectContaining({name: "Project B"})}));
        expect((await registry.list()).map((item) => item.location).sort()).toEqual([projectA, projectB].sort());
    });

    it("still relocates to an unregistered project location", async () => {
        const {registration, registry} = service();
        await registry.upsert(entry(projectA, "Project A"));
        await registry.upsert(entry(projectB, "Project B"));

        const result = await registration.relocate(projectA, projectC);

        expect(result.status).toBe("ok");
        expect((await registry.list()).map((item) => item.location).sort()).toEqual([projectB, projectC].sort());
    });
});
