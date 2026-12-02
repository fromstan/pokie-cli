import fs from "fs";
import os from "os";
import path from "path";

import type {StudioBlueprintService} from "../../server/blueprint/StudioBlueprintService.js";
import {InMemoryStudioProjectRegistry} from "../../server/InMemoryStudioProjectRegistry.js";
import type {StudioHomeService} from "../../server/home/StudioHomeService.js";
import {StudioFsBrowseService} from "../../server/home/StudioFsBrowseService.js";
import {FileStudioJobRepository} from "../../server/jobs/FileStudioJobRepository.js";
import {StudioJobService} from "../../server/jobs/StudioJobService.js";
import {StudioPreferencesService} from "../../server/preferences/StudioPreferencesService.js";
import {StudioProjectRegistrationService} from "../../server/StudioProjectRegistrationService.js";
import {StudioServer} from "../../server/StudioServer.js";

describe("Studio default filesystem browser", () => {
    let directory: string;
    let previousCwd: string;

    beforeEach(() => {
        previousCwd = process.cwd();
        directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-studio-fs-browse-"));
        // Every relative action destination (Build/Export, Save, ...) is resolved against the process
        // working directory, so the browser's own hint has to use the same base.
        process.chdir(directory);
    });

    afterEach(() => {
        process.chdir(previousCwd);
        fs.rmSync(directory, {recursive: true, force: true});
    });

    it("resolves typed relative paths against the server working directory instead of the installed UI root", () => {
        const studioRoot = path.join(directory, "node_modules", "@fromstan", "pokie-studio", "dist", "client");
        fs.mkdirSync(studioRoot, {recursive: true});

        const server = new StudioServer({
            pokieVersion: "2.0.6",
            studioRoot,
            homeService: {} as StudioHomeService,
            blueprintService: {} as StudioBlueprintService,
            jobService: new StudioJobService(new FileStudioJobRepository(path.join(directory, "jobs"))),
            preferencesService: new StudioPreferencesService(),
            projectRegistrationService: new StudioProjectRegistrationService(new InMemoryStudioProjectRegistry()),
        });

        // The field's own preview is advisory, so a not-yet-created destination is reported as
        // "absent" but must still carry the path the action itself will use.
        const result = (server as unknown as {fsBrowseService: StudioFsBrowseService}).fsBrowseService.browse(
            "qa-relative-path-check.xlsx",
            undefined,
            "file",
        );

        expect(result.resolvedPath).toBe(path.join(directory, "qa-relative-path-check.xlsx"));
        expect(result.resolvedPath).not.toContain(studioRoot);
    });
});
