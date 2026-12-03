import {StudioBlueprintService} from "../../server/blueprint/StudioBlueprintService.js";

describe("StudioBlueprintService game-model preview", () => {
    const service = new StudioBlueprintService("2.0.3", process.cwd(), {} as never);

    it("returns a clean unavailable reason for an incomplete object draft", () => {
        const projection = service.previewGameModel({});
        expect(projection.basics).toEqual({
            status: "unavailable",
            reason: "This draft can't be projected into a game model yet. Add or repair the required Blueprint sections and try again.",
        });
        for (const section of Object.values(projection)) {
            if (section.status === "unavailable") expect(section.reason).not.toMatch(/Cannot read properties|reading 'map'|undefined is not/);
        }
    });

    it("does not leak a raw TypeError for a malformed nested section", () => {
        const projection = service.previewGameModel({symbols: null, winModel: "not-a-mode"});
        for (const section of Object.values(projection)) {
            if (section.status === "unavailable") expect(section.reason).not.toMatch(/Cannot read properties|reading 'map'|undefined is not/);
        }
    });

    it("rejects a header line break before a Studio package build can publish an unloadable package", () => {
        const blueprint = {
            info: {id: "line-break", name: "Line\nBreak", version: "1.0.0"},
            reels: 2,
            rows: 1,
            symbols: ["A"],
            paytable: {A: {2: 1}},
            reelStrips: [["A"], ["A"]],
        };

        const preview = service.previewBuild(blueprint);
        expect(preview.status).toBe("invalid");
        if (preview.status === "invalid") {
            expect(preview.errors).toContainEqual(expect.objectContaining({
                code: "blueprint-header-line-break",
                message: expect.stringContaining('"info.name" contains a line break'),
            }));
        }
        // A Blueprint that cannot build a package is still a valid authoring document; ordinary
        // validation and PAR export must not inherit the generated-source restriction.
        expect(service.validate(blueprint).status).toBe("ok");
    });
});
