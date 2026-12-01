import type {SimulationReport} from "@fromstan/pokie-core";
import {isSimulationReport as hasSimulationReportShape} from "@fromstan/pokie-core";
import {validateSimulationReportExtensions} from "@fromstan/pokie-core";

// Reads a saved simulation report from disk, so supplied optional structures must be complete before any
// renderer or differ touches them; missing extension fields remain valid legacy support.
export function isSimulationReport(value: unknown): value is SimulationReport {
    if (typeof value !== "object" || value === null) {
        return false;
    }
    validateSimulationReportExtensions(value as Record<string, unknown>);
    return hasSimulationReportShape(value);
}
