import type {ReelStripGenerationDiagnostic} from "@fromstan/pokie-core";

// Per-reel previews run each "generated" entry through its own isolated
// resolveReelStripGeneration() call, where that reel's spec is always at index 0. Diagnostics that
// quote the authored path (for example "Could not build reelStripGeneration[0].constraints") would
// therefore misreport the real position in the caller's blueprint. Remap them to the reel actually
// being previewed so CLI and Studio users see the path they can fix.
export function remapReelStripGenerationDiagnostics(
    diagnostics: ReelStripGenerationDiagnostic[],
    reelIndex: number,
): ReelStripGenerationDiagnostic[] {
    const isolatedPrefix = "Could not build reelStripGeneration[0].constraints:";
    const authoredPrefix = `Could not build reelStripGeneration[${reelIndex}].constraints:`;
    return diagnostics.map((diagnostic) => ({
        ...diagnostic,
        violations: diagnostic.violations.map((violation) => ({
            ...violation,
            message: violation.message.startsWith(isolatedPrefix)
                ? `${authoredPrefix}${violation.message.slice(isolatedPrefix.length)}`
                : violation.message,
        })),
    }));
}
