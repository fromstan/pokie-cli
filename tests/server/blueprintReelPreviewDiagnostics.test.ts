import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {StudioBlueprintService} from "../../server/blueprint/StudioBlueprintService.js";
import {StudioHomeService} from "../../server/home/StudioHomeService.js";

describe("StudioBlueprintService reel preview diagnostics", () => {
    it("quotes the real authored reel index for a per-reel constraint-config failure", () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-reel-preview-index-"));
        try {
            const service = new StudioBlueprintService(
                "2.0.0",
                path.join(directory, "studio-root"),
                new StudioHomeService("2.0.0"),
            );
            const blueprint = {
                info: {id: "preview-index", name: "Preview index", version: "1.0.0"},
                reels: 2,
                rows: 3,
                symbols: ["A"],
                paytable: {A: {"3": 5}},
                reelStripGeneration: [
                    {type: "generated", length: 3, symbolCounts: {A: 3}, seed: 1},
                    {
                        type: "generated",
                        length: 3,
                        symbolCounts: {A: 3},
                        seed: 2,
                        constraints: [{type: "stack", minimumLength: 1, maximumSymbolsInWindow: 2}],
                    },
                ],
            };

            const view = service.previewReelStripGeneration(blueprint);
            const preview = view.reels.find((reel) => reel.reelIndex === 1);

            expect(preview?.success).toBe(false);
            const messages = (preview?.diagnostics ?? [])
                .flatMap((diagnostic) => diagnostic.violations)
                .map((violation) => violation.message)
                .join("\n");
            expect(messages).toContain("reelStripGeneration[1].constraints");
            expect(messages).not.toContain("reelStripGeneration[0]");
        } finally {
            fs.rmSync(directory, {recursive: true, force: true});
        }
    });
});
