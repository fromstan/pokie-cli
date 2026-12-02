import fs from "fs";
import path from "path";

// Import reads an exchange source as a self-contained artifact. Follow a symlink and the bytes can come
// from outside that boundary; certification acquisition already rejects this shape. Keep imports aligned
// without rejecting a caller-selected directory symlink: only symlinked files inside the source do.
export function assertNoSymlinkedExchangeFiles(sourcePath: string, label: string): void {
    let stats: fs.Stats;
    try {
        stats = fs.lstatSync(sourcePath);
    } catch {
        return;
    }
    if (stats.isSymbolicLink()) {
        throw new Error(
            `"${sourcePath}" is a symbolic link. ${label} import reads only regular files; pass the real file path instead.`,
        );
    }
    if (!stats.isDirectory()) return;
    for (const entry of fs.readdirSync(sourcePath)) {
        const entryPath = path.join(sourcePath, entry);
        let entryStats: fs.Stats;
        try {
            entryStats = fs.lstatSync(entryPath);
        } catch {
            continue;
        }
        if (entryStats.isSymbolicLink()) {
            throw new Error(
                `"${entryPath}" is a symbolic link inside the ${label} source. Replace it with a regular file before importing.`,
            );
        }
    }
}
