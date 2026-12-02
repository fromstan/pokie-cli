import path from "path";
import {describeOutputDestinationError} from "./describeOutputDestinationError.js";

// Directory/file publication (Stake exports, outcome libraries, certification packs, TypeScript
// packages, Blueprint files, PAR workbooks) proves or stages its work through a randomly named sibling
// such as `.NAME.atomic-preflight-<hex>`, `NAME.tmp-<hex>` or `.NAME.staging-<hex>`. A failure while
// creating that sibling therefore carries the temporary path, not the path the user asked for. Name the
// real destination so the remedy points at the caller's --out value instead of a path they never chose.
const ATOMIC_PROBE_BASENAME = /^\.(.+)\.atomic-preflight-[0-9a-f]+$/;
const DOT_TEMPORARY_BASENAME = /^\.(.+)\.tmp-[0-9a-f]+$/;
const DOT_STAGING_BASENAME = /^\.(.+)\.staging-[0-9a-f]+$/;
const PLAIN_TEMPORARY_BASENAME = /^(.+)\.tmp-[0-9a-f]+$/;
const PLAIN_STAGING_BASENAME = /^(.+)\.staging-[0-9a-f]+$/;

export function describeAtomicPublicationError(error: unknown): string | undefined {
    const failedPath = (error as {path?: unknown} | null)?.path;
    if (typeof failedPath !== "string") return undefined;
    const basename = path.basename(failedPath);
    const match = ATOMIC_PROBE_BASENAME.exec(basename) ??
        DOT_TEMPORARY_BASENAME.exec(basename) ??
        DOT_STAGING_BASENAME.exec(basename) ??
        PLAIN_TEMPORARY_BASENAME.exec(basename) ??
        PLAIN_STAGING_BASENAME.exec(basename);
    if (match === null) return undefined;

    const destination = path.join(path.dirname(failedPath), match[1]);
    const described = describeOutputDestinationError(destination, error);
    if (described !== undefined) return described;
    return `Could not prepare output directory "${destination}". Choose a different output path or check its parent folder and permissions.`;
}
