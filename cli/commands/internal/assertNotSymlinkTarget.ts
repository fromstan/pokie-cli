import fs from "fs";

// In-place Blueprint writers use an atomic rename, which replaces a final symlink rather than editing
// its target. That silently leaves the real design unchanged and turns the link into a regular file,
// so refuse the write and tell the operator where the actual edit should go.
export function assertNotSymlinkTarget(filePath: string, remedy: string): void {
    let stats: fs.Stats;
    try {
        stats = fs.lstatSync(filePath);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
            return;
        }
        throw error;
    }
    if (stats.isSymbolicLink()) {
        throw new Error(`"${filePath}" is a symbolic link. ${remedy}`);
    }
}
