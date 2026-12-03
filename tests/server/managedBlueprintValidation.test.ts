import {GameBlueprintValidator} from "@fromstan/pokie-core";
import {StudioBlueprintService} from "../../server/blueprint/StudioBlueprintService.js";

describe("Studio managed Blueprint save validation", () => {
    it("rejects a structurally invalid draft before choosing a destination", () => {
        const service = new StudioBlueprintService(
            "test",
            "/tmp/studio-root",
            {} as never,
            undefined,
            new GameBlueprintValidator(),
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            {
                resolveIndependentProjectDirectory: () => {
                    throw new Error("A managed destination must not be chosen for an invalid draft.");
                },
            } as never,
        );

        const result = service.saveManaged({
            reels: 3,
            rows: 1,
            symbols: ["A"],
            paytable: {A: {1: 1}},
            reelStrips: [["A"], ["A"], ["A"]],
            availableBets: [1],
        });

        expect(result).toMatchObject({status: "error"});
        expect((result as {error: string}).error).toContain('"info" must be an object');
    });
});
