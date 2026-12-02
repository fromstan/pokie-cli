// Generated packages start with a `// Game: <name> (id: "<id>", version <version>)` header comment.
// Core's Blueprint schema accepts any non-empty string there, but a line terminator inside one of
// those values ends the comment early and leaves a syntactically invalid generated module. Both the
// CLI build and Studio's Blueprint build/validate boundary use this one check so neither can publish
// a package that cannot be loaded.
const LINE_BREAK = /[\r\n\u2028\u2029]/;

export function describeBlueprintHeaderLineBreak(blueprint: unknown): string | undefined {
    if (typeof blueprint !== "object" || blueprint === null) return undefined;
    const info = (blueprint as {info?: unknown}).info;
    if (typeof info !== "object" || info === null) return undefined;
    for (const field of ["name", "id", "version"] as const) {
        const value = (info as Record<string, unknown>)[field];
        if (typeof value === "string" && LINE_BREAK.test(value)) {
            return `"info.${field}" contains a line break, which would corrupt the generated package header. Remove the line break and rebuild.`;
        }
    }
    return undefined;
}
