import {describeDestinationFilesystemProblem} from "@fromstan/pokie-core";

// The shared core formatter covers the common filesystem codes but intentionally leaves ENOENT to the
// caller, because a missing input is often a different story than a missing output parent. Every CLI
// artifact writer already established that its destination is meant to be created, so an ENOENT while
// staging or opening it means the requested parent cannot hold the output (a missing directory, /proc,
// or another filesystem boundary). Name the destination rather than the random staging path.
export function describeOutputDestinationError(destination: string, error: unknown): string | undefined {
    const described = describeDestinationFilesystemProblem(destination, error);
    if (described !== undefined) return described;
    const code = (error as {details?: {code?: unknown}} | null)?.details?.code ??
        (error as {code?: unknown} | null)?.code;
    if (typeof code === "string") {
        const byCode = describeDestinationFilesystemProblem(destination, {code});
        if (byCode !== undefined) return byCode;
        if (code === "ENOENT") {
            return `Could not create "${destination}" because its parent folder is missing or cannot hold a temporary file. ` +
                "Create the parent folder or choose an existing writable folder.";
        }
    }
    return undefined;
}
