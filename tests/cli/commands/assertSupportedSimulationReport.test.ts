import {assertSupportedSimulationReport} from "../../../cli/commands/internal/assertSupportedSimulationReport.js";

describe("assertSupportedSimulationReport", () => {
    it("rejects an explicitly unsupported schema version", () => {
        expect(() => assertSupportedSimulationReport({schemaVersion: 999}, "sim.json")).toThrow(
            '"sim.json" uses unsupported simulation report schemaVersion 999; this POKIE understands version 1.',
        );
    });

    it("rejects impossible numeric metrics", () => {
        expect(() => assertSupportedSimulationReport({schemaVersion: 1, rtp: -1}, "sim.json")).toThrow(
            '"sim.json" has an invalid rtp metric (-1); simulation reports require a finite non-negative number.',
        );
        expect(() => assertSupportedSimulationReport({schemaVersion: 1, hitFrequency: Number.NaN}, "sim.json")).toThrow(/invalid hitFrequency metric/);
        expect(() => assertSupportedSimulationReport({schemaVersion: 1, maxWin: null}, "sim.json")).toThrow(/invalid maxWin metric/);
    });

    it("rejects an invalid worker count", () => {
        expect(() => assertSupportedSimulationReport({schemaVersion: 1, workers: 0}, "sim.json")).toThrow(
            '"sim.json" has an invalid workers metric (0); simulation reports require a positive integer worker count.',
        );
        expect(() => assertSupportedSimulationReport({schemaVersion: 1, workers: 1.5}, "sim.json")).toThrow(/invalid workers metric/);
    });

    it("checks every mode in a report set", () => {
        expect(() => assertSupportedSimulationReport({modes: {base: {schemaVersion: 1, rtp: 0.9}, ante: {schemaVersion: 2}}}, "set.json")).toThrow(
            '"set.json" mode "ante" uses unsupported simulation report schemaVersion 2;',
        );
    });

    it("rejects a report with no schema version", () => {
        expect(() => assertSupportedSimulationReport({game: {id: "g"}, rounds: 1}, "legacy.json")).toThrow(
            '"legacy.json" uses unsupported simulation report schemaVersion missing;',
        );
    });
});
