import type {SimulationReport, SimulationReportSet} from "@fromstan/pokie-core";

// Saved reports are evidence. Reject a schema this CLI does not understand and impossible metric
// values instead of rendering/comparing them under the current field semantics. Missing legacy fields
// remain accepted; only explicitly present values are checked.
const NON_NEGATIVE_METRICS = ["rtp", "hitFrequency", "maxWin", "totalBet", "totalWin", "durationMs", "spinsPerSecond"] as const;

function assertMetrics(value: unknown, source: string, context: string, requireSchema: boolean): void {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return;
    const report = value as Record<string, unknown>;
    if (requireSchema && report.schemaVersion !== 1) {
        const version = report.schemaVersion === undefined ? "missing" : JSON.stringify(report.schemaVersion);
        throw new Error(
            `"${source}"${context} uses unsupported simulation report schemaVersion ${version}; ` +
                'this POKIE understands version 1. Re-run "pokie sim" with this POKIE version to produce a current report.',
        );
    }
    for (const field of NON_NEGATIVE_METRICS) {
        const metric = report[field];
        if (metric === undefined) continue;
        if (typeof metric !== "number" || !Number.isFinite(metric) || metric < 0) {
            throw new Error(
                `"${source}"${context} has an invalid ${field} metric (${JSON.stringify(metric)}); ` +
                    "simulation reports require a finite non-negative number.",
            );
        }
    }
    if (report.workers !== undefined && (typeof report.workers !== "number" || !Number.isInteger(report.workers) || report.workers < 1)) {
        throw new Error(
            `"${source}"${context} has an invalid workers metric (${JSON.stringify(report.workers)}); ` +
                "simulation reports require a positive integer worker count.",
        );
    }
}

export function assertSupportedSimulationReport(
    value: SimulationReport | SimulationReportSet | unknown,
    source: string,
): void {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return;
    const report = value as Record<string, unknown>;
    const modes = report.modes;
    if (typeof modes === "object" && modes !== null && !Array.isArray(modes)) {
        for (const [modeName, modeReport] of Object.entries(modes)) {
            assertMetrics(modeReport, source, ` mode "${modeName}"`, true);
        }
        return;
    }
    if (!("schemaVersion" in report || "rounds" in report || "requestedRounds" in report || "rtp" in report)) return;
    assertMetrics(report, source, "", true);
}
