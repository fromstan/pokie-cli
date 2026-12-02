import {formatAnalysisNumber} from "../../formatAnalysisNumber.js";
import type {OutcomeSourceProjectModeAnalysis, OutcomeSourceProjectReport} from "@fromstan/pokie-core";

// The one place a resolved "outcomeLibrary"/"stakeAdapter" project's own OutcomeSourceProjectReport (see
// OutcomeSourceProjectAnalyzer) is turned into human-readable text -- shared by ReportCommand (which reaches
// it after a mistakenly-given "pokie report" target turns out to resolve to one) and OutcomeSourceCommand's
// own "inspect" verb (a direct, first-class route to the same reader), so both print the exact same
// descriptor/limitations/issues/analysis shape rather than two independently-drifting renderings of the
// same report. "issues" wins over "modes" whenever the reader found a structural problem (see
// OutcomeSourceProjectReport's own doc comment): "modes" is always empty in that case, so there is never an
// analysis to print alongside a malformed source's own diagnostics.
//
// Coverage is deliberately part of the report, not an assumption: a native bundle records whether its
// weights came from a complete sweep ("exact") or a deterministic sample of a larger space
// ("capped-coverage"). Calling a sampled bundle "exact" would invite an author to treat a sample estimate
// as the game's RTP, which is exactly the mistake this boundary must prevent.

function coverageLabel(mode: OutcomeSourceProjectModeAnalysis): string {
    const generator = mode.generator;
    if (generator === undefined) return "coverage metadata unavailable";
    if (generator.strategy === "exact") return "exact enumeration";
    return "sampled coverage (not exact)";
}

function coverageDetail(mode: OutcomeSourceProjectModeAnalysis): string | undefined {
    const generator = mode.generator;
    if (generator === undefined) return undefined;
    const raw = String(generator.totalOutcomeSpaceSize);
    const sampled = String(generator.sampledRawCount);
    if (generator.strategy === "exact") {
        return `every reachable outcome in ${raw} raw reel-stop combination(s) was enumerated; weights are exact counts.`;
    }
    return `${sampled} deterministic draw(s) from ${raw} possible reel-stop combination(s); RTP and payout probabilities are sample estimates, not exact game RTP.`;
}

function analysisProblem(mode: OutcomeSourceProjectModeAnalysis): string | undefined {
    const raw = mode.analysis as unknown;
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return "the stored analysis is not an object";
    const analysis = raw as Record<string, unknown>;
    const required = ["rtp", "hitFrequency", "standardDeviation"];
    const missing = required.filter((key) => typeof analysis[key] !== "number" || !Number.isFinite(analysis[key] as number));
    if (missing.length > 0) return `the stored analysis has missing or non-numeric ${missing.join(", ")}`;
    const numericFields = ["zeroWinFrequency", "variance", "maxWin", "maxPayoutMultiplier", "maxWinProbability"];
    const invalid = numericFields.filter((key) => analysis[key] !== undefined && (typeof analysis[key] !== "number" || !Number.isFinite(analysis[key] as number)));
    if (invalid.length > 0) return `the stored analysis has non-numeric ${invalid.join(", ")}`;
    const distribution = analysis.payoutDistribution;
    if (distribution !== undefined) {
        if (!Array.isArray(distribution)) return "the stored analysis has an invalid payoutDistribution";
        const badBucket = distribution.some((bucket) => {
            if (typeof bucket !== "object" || bucket === null || Array.isArray(bucket)) return true;
            const record = bucket as Record<string, unknown>;
            const probability = record.probability;
            const validProbability = (typeof probability === "number" && Number.isFinite(probability)) ||
                (typeof probability === "string" && probability.trim().length > 0);
            return typeof record.payoutMultiplier !== "number" ||
                !Number.isFinite(record.payoutMultiplier as number) ||
                !validProbability;
        });
        if (badBucket) return "the stored analysis has an invalid payoutDistribution";
    }
    return undefined;
}

function hasSampledCoverage(report: OutcomeSourceProjectReport): boolean {
    return report.modes.some((mode) => mode.generator?.strategy === "capped-coverage");
}

function analysisHeading(report: OutcomeSourceProjectReport): string {
    return hasSampledCoverage(report) ? "Sampled analysis" : "Outcome analysis";
}

function scopeNote(): string {
    return "Outcome weights describe one paid entry spin; feature payouts that settle in later rounds (free games, respins, Lock & Spin and similar) are outside this source and must be analysed separately.";
}

function coverageRows(report: OutcomeSourceProjectReport): string[] {
    return report.modes.map((mode) => {
        const detail = coverageDetail(mode);
        const features = mode.generator?.sourceFeatures ?? [];
        const featureNote = features.length === 0 ? "" : ` Feature scope: paid-spin only; ${features.join(", ")} settle later.`;
        return `${mode.modeName}: ${coverageLabel(mode)}${detail === undefined ? "" : ` — ${detail}`}${featureNote}`;
    });
}

export function renderOutcomeSourceReport(targetPath: string, report: OutcomeSourceProjectReport): string {
    const lines: string[] = [
        `"${targetPath}" is a "${report.descriptor.kind}" canonical outcome source (streaming: ${report.descriptor.streaming}).`,
        ...report.descriptor.limitations.map((limitation) => `  limitation: ${limitation}`),
        `  scope: ${scopeNote()}`,
    ];

    if (report.issues.length > 0) {
        lines.push("", `${report.issues.length} issue(s) found while reading it:`);
        for (const issue of report.issues) {
            lines.push(`  ${issue.severity}  ${issue.code}: ${issue.message}`);
        }
    }

    if (report.warnings !== undefined && report.warnings.length > 0) {
        lines.push("", "Sanity warnings:");
        for (const warning of report.warnings) lines.push(`  warning  ${warning}`);
    }

    if (report.modes.length === 0) {
        return lines.join("\n");
    }

    lines.push("", `${analysisHeading(report)} (no simulation -- each outcome's own declared weight is applied):`);
    for (const mode of report.modes) {
        const problem = analysisProblem(mode);
        if (problem !== undefined) {
            lines.push(`  mode "${mode.modeName}": analysis unavailable — ${problem}; run "pokie validate ${report.rootPath} --deep" or rebuild the library.`);
            continue;
        }
        lines.push(
            `  mode "${mode.modeName}": ${coverageLabel(mode)}, rtp ${formatAnalysisNumber(mode.analysis.rtp * 100, 2)}%, ` +
                `hit frequency ${formatAnalysisNumber(mode.analysis.hitFrequency * 100, 2)}%, ` +
                `standard deviation ${formatAnalysisNumber(mode.analysis.standardDeviation, 4)}`,
        );
        const detail = coverageDetail(mode);
        if (detail !== undefined) lines.push(`    coverage: ${detail}`);
        const features = mode.generator?.sourceFeatures ?? [];
        if (features.length > 0) {
            lines.push(`    feature scope: paid-spin only — ${features.join(", ")} settle later, so whole-round RTP is not established.`);
            lines.push('    next: use "pokie sim" for a whole-round estimate, or Studio exact math for an authored additive free-games total.');
        }
    }

    return lines.join("\n");
}

// Authored mode names, diagnostic messages and generator metadata can contain Markdown/HTML control text.
// Escape it before placing it in a document; the HTML renderer already does the equivalent. A Markdown viewer
// that allows raw HTML would otherwise execute an authored `<img onerror=...>` carried through a validation
// diagnostic.
function escapeMarkdownText(value: string): string {
    return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeMarkdownTableCell(value: string): string {
    return escapeMarkdownText(value).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

// `outcomesource inspect` intentionally keeps its compact terminal rendering above. `pokie report`, however,
// advertises document formats, so its outcome-source route uses these format-specific documents rather than
// claiming that a plain terminal transcript is HTML.
export function renderOutcomeSourceMarkdown(targetPath: string, report: OutcomeSourceProjectReport): string {
    const lines = [
        "# Outcome Source Report",
        "",
        `- **Path**: \`${escapeMarkdownText(targetPath)}\``,
        `- **Kind**: ${escapeMarkdownText(report.descriptor.kind)}`,
        `- **Streaming**: ${report.descriptor.streaming ? "yes" : "no"}`,
        "",
        "## Reproducibility",
        "",
        `- **Source root**: \`${escapeMarkdownText(report.rootPath)}\``,
        "- **Analysis**: each outcome's own declared weight is read and applied exactly; no simulation was run.",
        `- **Scope**: ${scopeNote()}`,
    ];

    if (report.descriptor.limitations.length > 0) {
        lines.push("", "## Limitations and recommendations", "", ...report.descriptor.limitations.map((limitation) => `- ${escapeMarkdownText(limitation)}`));
    }
    if (report.issues.length > 0) {
        lines.push("", "## Warnings", "", ...report.issues.map((issue) => `- **${escapeMarkdownText(issue.severity)} ${escapeMarkdownText(issue.code)}**: ${escapeMarkdownText(issue.message)}`));
    }
    if (report.warnings !== undefined && report.warnings.length > 0) {
        lines.push("", "## Sanity warnings", "", ...report.warnings.map((warning) => `- ${escapeMarkdownText(warning)}`));
    }
    if (report.modes.length > 0) {
        const analysisWarnings = report.modes.flatMap((mode) => {
            const problem = analysisProblem(mode);
            return problem === undefined ? [] : [`- **mode "${escapeMarkdownText(mode.modeName)}"**: analysis unavailable — ${escapeMarkdownText(problem)}; run \`pokie validate ${escapeMarkdownText(report.rootPath)} --deep\` or rebuild the library.`];
        });
        if (analysisWarnings.length > 0) lines.push("", "## Analysis warnings", "", ...analysisWarnings);
        lines.push("", `## ${analysisHeading(report)}`, "");
        lines.push(...coverageRows(report).map((row) => `- ${escapeMarkdownText(row)}`));
        lines.push("", "| Mode | RTP | Hit frequency | Standard deviation |", "| --- | --- | --- | --- |");
        report.modes.forEach((mode) => {
            const problem = analysisProblem(mode);
            lines.push(problem === undefined
                ? `| ${escapeMarkdownTableCell(mode.modeName)} | ${formatAnalysisNumber(mode.analysis.rtp * 100, 2)}% | ${formatAnalysisNumber(mode.analysis.hitFrequency * 100, 2)}% | ${formatAnalysisNumber(mode.analysis.standardDeviation, 4)} |`
                : `| ${escapeMarkdownTableCell(mode.modeName)} | unavailable | unavailable | unavailable |`);
        });
    }
    return lines.join("\n") + "\n";
}

export function renderOutcomeSourceHtml(targetPath: string, report: OutcomeSourceProjectReport): string {
    const escapeHtml = (value: string): string => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const list = (items: readonly string[]): string[] => ["        <ul>", ...items.map((item) => `            <li>${escapeHtml(item)}</li>`), "        </ul>"];
    const rows = report.modes.map((mode) => {
        const problem = analysisProblem(mode);
        return problem === undefined
            ? `            <tr><td>${escapeHtml(mode.modeName)}</td><td>${escapeHtml(coverageLabel(mode))}</td><td>${formatAnalysisNumber(mode.analysis.rtp * 100, 2)}%</td><td>${formatAnalysisNumber(mode.analysis.hitFrequency * 100, 2)}%</td><td>${formatAnalysisNumber(mode.analysis.standardDeviation, 4)}</td></tr>`
            : `            <tr><td>${escapeHtml(mode.modeName)}</td><td>${escapeHtml(coverageLabel(mode))}</td><td>unavailable</td><td>unavailable</td><td>unavailable</td></tr>`;
    });
    const analysisWarnings = report.modes.flatMap((mode) => {
        const problem = analysisProblem(mode);
        return problem === undefined ? [] : [`Mode "${mode.modeName}": analysis unavailable — ${problem}; run "pokie validate ${report.rootPath} --deep" or rebuild the library.`];
    });

    return [
        "<!DOCTYPE html>",
        '<html lang="en">',
        "<head>",
        '    <meta charset="utf-8">',
        "    <title>Outcome Source Report</title>",
        "</head>",
        "<body>",
        "    <article>",
        "        <h1>Outcome Source Report</h1>",
        "        <table><tbody>",
        `            <tr><th scope="row">Path</th><td><code>${escapeHtml(targetPath)}</code></td></tr>`,
        `            <tr><th scope="row">Kind</th><td>${escapeHtml(report.descriptor.kind)}</td></tr>`,
        `            <tr><th scope="row">Streaming</th><td>${report.descriptor.streaming ? "yes" : "no"}</td></tr>`,
        "        </tbody></table>",
        "        <section><h2>Reproducibility</h2>",
        ...list([`Source root: ${report.rootPath}`, "Analysis: each outcome's own declared weight is read and applied exactly; no simulation was run.", `Scope: ${scopeNote()}`]),
        "        </section>",
        ...(report.descriptor.limitations.length > 0 ? ["        <section><h2>Limitations and recommendations</h2>", ...list(report.descriptor.limitations), "        </section>"] : []),
        ...(report.issues.length > 0 ? ["        <section><h2>Warnings</h2>", ...list(report.issues.map((issue) => `${issue.severity} ${issue.code}: ${issue.message}`)), "        </section>"] : []),
        ...(report.warnings !== undefined && report.warnings.length > 0 ? ["        <section><h2>Sanity warnings</h2>", ...list(report.warnings), "        </section>"] : []),
        ...(analysisWarnings.length > 0 ? ["        <section><h2>Analysis warnings</h2>", ...list(analysisWarnings), "        </section>"] : []),
        ...(rows.length > 0 ? [
            `        <section><h2>${escapeHtml(analysisHeading(report))}</h2>`,
            "        <h3>Coverage</h3>",
            ...list(coverageRows(report)),
            "        <table><thead><tr><th>Mode</th><th>Coverage</th><th>RTP</th><th>Hit frequency</th><th>Standard deviation</th></tr></thead><tbody>",
            ...rows,
            "        </tbody></table></section>",
        ] : []),
        "    </article>",
        "</body>",
        "</html>",
        "",
    ].join("\n");
}
