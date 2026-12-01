// True for the two filesystem errors a caller usually causes by naming a path that is absent or by
// pointing at a file where a project directory would be expected. Commands with their own resolver
// boundaries use this to translate those two raw Node errors into a "validate this path" diagnostic,
// while leaving richer domain errors (RuntimePreparationError, a missing package entry, etc.) intact.
export function isMissingPathError(error: unknown): boolean {
    const code = (error as NodeJS.ErrnoException | null | undefined)?.code;
    return code === "ENOENT" || code === "ENOTDIR";
}
