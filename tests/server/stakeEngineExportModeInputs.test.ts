import {validateStakeEngineExportRequest} from "../../server/stakeengine/validateStakeEngineExportRequest.js";
import {validateStakeEngineExportModeInputs} from "../../server/stakeengine/validateStakeEngineExportModeInputs.js";
import {validateStakeEngineExportValidateRequest} from "../../server/stakeengine/validateStakeEngineExportValidateRequest.js";

describe("Stake Engine export mode inputs", () => {
    it("treats an omitted mode list as the canonical empty goal", () => {
        expect(validateStakeEngineExportModeInputs(undefined, true)).toEqual([]);
        expect(validateStakeEngineExportValidateRequest({})).toEqual({modes: []});
        expect(validateStakeEngineExportRequest({outDir: "stake-out"})).toEqual({modes: [], outDir: "stake-out", overwrite: false});
    });

    it("still rejects missing mode lists when a non-empty action is required", () => {
        expect(() => validateStakeEngineExportModeInputs(undefined)).toThrow(/"modes" must be a non-empty array/);
        expect(() => validateStakeEngineExportModeInputs([])).toThrow(/"modes" must be a non-empty array/);
    });

    it("keeps rejecting malformed mode rows", () => {
        expect(() => validateStakeEngineExportModeInputs([{modeName: "", cost: 1}], true)).toThrow(/modeName/);
        expect(() =>
            validateStakeEngineExportModeInputs([{modeName: "base", cost: "1", librarySelector: {kind: "json", path: "/tmp/lib.json"}}], true),
        ).toThrow(/cost/);
    });
});
