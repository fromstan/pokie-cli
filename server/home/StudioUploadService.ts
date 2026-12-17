import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type StudioUploadItem = {
    path: string;
    dataBase64: string;
    append?: boolean;
};

export type StudioUploadRequest = {
    uploadId?: unknown;
    kind?: unknown;
    directoryName?: unknown;
    done?: unknown;
    files?: unknown;
};

export type StudioUploadResult =
    | {status: "pending"}
    | {status: "selected"; path: string; displayPath: string}
    | {status: "error"; message: string};

const UPLOAD_ID = /^[a-zA-Z0-9_-]{8,80}$/;
const MAX_FILE_BYTES = 200 * 1_048_576;
const MAX_UPLOAD_BYTES = 500 * 1_048_576;
const MAX_UPLOAD_FILES = 5000;
const MAX_BATCH_BYTES = 12 * 1_048_576;

/**
 * Browser-selected files for remote/headless Studio sessions. The browser cannot expose a real
 * filesystem path, so it sends the bytes; this service writes them under a per-upload temp directory
 * and returns that server-side path for the existing path-based import/load endpoints. The write is
 * confined to the uploads root: no absolute paths, no traversal and no arbitrary host locations.
 */
export class StudioUploadService {
    private readonly root: string;
    private readonly totals = new Map<string, {bytes: number; files: number}>();

    constructor(root = path.join(os.tmpdir(), "pokie-studio-uploads")) {
        this.root = root;
    }

    public upload(request: StudioUploadRequest): StudioUploadResult {
        if (typeof request !== "object" || request === null || Array.isArray(request)) {
            return {status: "error", message: "Invalid upload request."};
        }
        const uploadId = request.uploadId;
        const kind = request.kind;
        const files = request.files;
        if (typeof uploadId !== "string" || !UPLOAD_ID.test(uploadId)) {
            return {status: "error", message: "Invalid upload id."};
        }
        if (kind !== "file" && kind !== "directory") {
            return {status: "error", message: 'Upload kind must be "file" or "directory".'};
        }
        if (!Array.isArray(files)) {
            return {status: "error", message: "Upload files must be a list."};
        }
        const uploadDir = path.join(this.root, uploadId);
        let targetRoot: string;
        let selectedPath: string;
        let displayPath: string;
        if (kind === "file") {
            const first = files[0] as Partial<StudioUploadItem> | undefined;
            const segments = typeof first?.path === "string" ? safeSegments(first.path) : undefined;
            if (files.length !== 1 || segments === undefined || segments.length !== 1) {
                return {status: "error", message: "A file upload needs exactly one safe file name."};
            }
            targetRoot = uploadDir;
            selectedPath = path.join(uploadDir, segments[0]!);
            displayPath = segments[0]!;
            fs.mkdirSync(uploadDir, {recursive: true});
        } else {
            const directoryName = typeof request.directoryName === "string" && safeSegment(request.directoryName) !== undefined
                ? request.directoryName
                : "uploaded-folder";
            targetRoot = path.join(uploadDir, directoryName);
            selectedPath = targetRoot;
            displayPath = directoryName;
            fs.mkdirSync(targetRoot, {recursive: true});
        }

        const totals = this.totals.get(uploadId) ?? {bytes: 0, files: 0};
        try {
            for (const item of files as unknown[]) {
                if (typeof item !== "object" || item === null || Array.isArray(item)) {
                    throw new UploadRejected("Invalid upload item.");
                }
                const entry = item as Partial<StudioUploadItem>;
                if (typeof entry.path !== "string" || typeof entry.dataBase64 !== "string") {
                    throw new UploadRejected("Upload item needs path and data.");
                }
                const segments = safeSegments(entry.path);
                if (segments === undefined) {
                    throw new UploadRejected("Upload path is not safe.");
                }
                if (!/^[A-Za-z0-9+/]*={0,2}$/.test(entry.dataBase64)) {
                    throw new UploadRejected("Upload data is not valid base64.");
                }
                const bytes = Buffer.from(entry.dataBase64, "base64");
                if (bytes.byteLength > MAX_FILE_BYTES || bytes.byteLength > MAX_BATCH_BYTES) {
                    throw new UploadRejected("Uploaded file is too large.");
                }
                totals.bytes += bytes.byteLength;
                if (entry.append !== true) totals.files += 1;
                if (totals.bytes > MAX_UPLOAD_BYTES || totals.files > MAX_UPLOAD_FILES) {
                    throw new UploadRejected("Upload is too large; choose a smaller file or folder.");
                }
                const target = path.resolve(targetRoot, ...segments);
                if (target !== targetRoot && !target.startsWith(`${path.resolve(targetRoot)}${path.sep}`)) {
                    throw new UploadRejected("Upload path escapes the upload directory.");
                }
                fs.mkdirSync(path.dirname(target), {recursive: true});
                if (entry.append === true) fs.appendFileSync(target, bytes);
                else fs.writeFileSync(target, bytes);
            }
        } catch (error) {
            this.totals.delete(uploadId);
            this.removeTree(uploadDir);
            if (error instanceof UploadRejected) return {status: "error", message: error.message};
            return {status: "error", message: error instanceof Error ? error.message : String(error)};
        }

        if (request.done === true) {
            this.totals.delete(uploadId);
            return {status: "selected", path: path.resolve(selectedPath), displayPath};
        }
        this.totals.set(uploadId, totals);
        return {status: "pending"};
    }

    private removeTree(target: string): void {
        try {
            fs.rmSync(target, {recursive: true, force: true});
        } catch {
            // Best-effort cleanup only.
        }
    }
}

class UploadRejected extends Error {}

function safeSegment(segment: string): string | undefined {
    if (typeof segment !== "string" || segment.length === 0 || segment === "." || segment === ".." || segment.includes("\0")) {
        return undefined;
    }
    return segment;
}

function safeSegments(value: string): string[] | undefined {
    if (value.length === 0 || value.startsWith("/") || value.startsWith("\\")) return undefined;
    const segments = value.split(/[\\/]+/).filter((segment) => segment.length > 0);
    if (segments.length === 0) return undefined;
    for (const segment of segments) {
        if (safeSegment(segment) === undefined) return undefined;
    }
    return segments;
}
