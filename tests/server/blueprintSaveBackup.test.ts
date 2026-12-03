import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {StudioBlueprintService} from "../../server/blueprint/StudioBlueprintService.js";
import {StudioHomeService} from "../../server/home/StudioHomeService.js";

describe("StudioBlueprintService source backups", () => {
    it("refuses to save through a symlink instead of replacing the link", () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-blueprint-symlink-"));
        try {
            const service = new StudioBlueprintService(
                "2.0.0",
                path.join(directory, "studio-root"),
                new StudioHomeService("2.0.0"),
            );
            const target = path.join(directory, "target.json");
            const link = path.join(directory, "blueprint.json");
            fs.symlinkSync(target, link);

            const result = service.save(link, {info: {id: "symlink-save", name: "Symlink save", version: "1.0.0"}}, true);

            expect(result).toEqual(expect.objectContaining({status: "error", error: expect.stringContaining("symbolic link")}));
            expect(fs.lstatSync(link).isSymbolicLink()).toBe(true);
            expect(fs.existsSync(target)).toBe(false);
        } finally {
            fs.rmSync(directory, {recursive: true, force: true});
        }
    });

    it("keeps the immediately previous authored file as a single .bak before overwriting", () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-blueprint-backup-"));
        try {
            const fixture = JSON.parse(fs.readFileSync(
                path.join(process.cwd(), "tests/e2e/fixtures/free-games-scope.json"),
                "utf8",
            )) as {info: {id: string; name: string}};
            fixture.info.id = "backup-e2e";
            fixture.info.name = "Backup E2E";
            const changed = structuredClone(fixture);
            changed.info.name = "Backup E2E changed";

            const service = new StudioBlueprintService(
                "2.0.0",
                path.join(directory, "studio-root"),
                new StudioHomeService("2.0.0"),
            );
            const source = path.join(directory, "blueprint.json");
            expect(service.save(source, fixture, false).status).toBe("ok");
            expect(fs.existsSync(`${source}.bak`)).toBe(false);

            expect(service.save(source, changed, true).status).toBe("ok");
            expect(JSON.parse(fs.readFileSync(source, "utf8")).info.name).toBe("Backup E2E changed");
            expect(JSON.parse(fs.readFileSync(`${source}.bak`, "utf8")).info.name).toBe("Backup E2E");
        } finally {
            fs.rmSync(directory, {recursive: true, force: true});
        }
    });
});
