import fs from "fs";
import os from "os";
import path from "path";

import {StudioBlueprintService} from "../../server/blueprint/StudioBlueprintService.js";
import {StudioHomeService} from "../../server/home/StudioHomeService.js";

// A valid 1x1 PNG header is enough for the import boundary under test here.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=", "base64");

describe("Studio symbol artwork staging", () => {
    it("removes the temporary staged image after the authored Blueprint save publishes it", () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-symbol-artwork-"));
        const source = path.join(directory, "selected.png");
        fs.writeFileSync(source, PNG);
        const service = new StudioBlueprintService("2.0.0", path.join(directory, "studio-root"), new StudioHomeService("2.0.0"));

        try {
            const imported = service.importSymbolArtwork(source);
            expect(imported.status).toBe("ok");
            if (imported.status !== "ok") return;
            const staged = path.join(os.tmpdir(), "pokie-studio-symbol-artwork", path.basename(imported.reference));
            expect(fs.existsSync(staged)).toBe(true);

            const target = path.join(directory, "blueprint.json");
            const result = service.save(target, {
                info: {id: "symbol-art", name: "Symbol Art", version: "1.0.0"},
                reels: 2,
                rows: 1,
                symbols: ["A"],
                paytable: {A: {2: 1}},
                reelStrips: [["A"], ["A"]],
                symbolArtwork: {A: imported.reference},
            }, false);

            expect(result.status).toBe("ok");
            expect(fs.existsSync(path.join(directory, imported.reference))).toBe(true);
            expect(fs.existsSync(staged)).toBe(false);
        } finally {
            fs.rmSync(directory, {recursive: true, force: true});
        }
    });
});
