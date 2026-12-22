import fs from "fs";
import path from "path";
import {fileURLToPath} from "url";

export type StudioSymbolPackSymbol = {
    symbolId: string;
    fileName: string;
    previewPath: string;
};

export type StudioSymbolPackView = {
    id: string;
    name: string;
    description?: string;
    symbols: StudioSymbolPackSymbol[];
    aliases: Record<string, string[]>;
};

type SymbolPackManifest = {
    id: string;
    name: string;
    description?: string;
    symbols: Record<string, string>;
    aliases?: Record<string, string[]>;
};

const PACK_ID = /^[a-z0-9][a-z0-9-]*$/;
const SYMBOL_ID = /^[A-Za-z0-9_-]+$/;
function packageRoot(): string {
    let directory = path.dirname(fileURLToPath(import.meta.url));
    for (;;) {
        if (fs.existsSync(path.join(directory, "package.json"))) return directory;
        const parent = path.dirname(directory);
        if (parent === directory) return directory;
        directory = parent;
    }
}

const ASSETS_ROOT = path.join(packageRoot(), "assets", "symbol-packs");

function readManifest(packId: string): SymbolPackManifest | undefined {
    if (!PACK_ID.test(packId)) return undefined;
    try {
        const raw = fs.readFileSync(path.join(ASSETS_ROOT, packId, "pack.json"), "utf8");
        const value = JSON.parse(raw) as Partial<SymbolPackManifest> | null;
        if (value === null || typeof value !== "object" || value.id !== packId || typeof value.name !== "string" || typeof value.symbols !== "object" || value.symbols === null) {
            return undefined;
        }
        return {
            id: value.id,
            name: value.name,
            ...(typeof value.description === "string" ? {description: value.description} : {}),
            symbols: Object.fromEntries(Object.entries(value.symbols).filter((entry): entry is [string, string] => typeof entry[1] === "string")),
            ...(value.aliases !== undefined ? {aliases: value.aliases} : {}),
        };
    } catch {
        return undefined;
    }
}

function previewPath(packId: string, symbolId: string): string {
    return `/api/symbol-packs/${encodeURIComponent(packId)}/${encodeURIComponent(symbolId)}`;
}

export function listSymbolPacks(): StudioSymbolPackView[] {
    let entries: fs.Dirent[];
    try {
        entries = fs.readdirSync(ASSETS_ROOT, {withFileTypes: true});
    } catch {
        return [];
    }
    return entries
        .filter((entry) => entry.isDirectory())
        .flatMap((entry) => {
            const pack = readManifest(entry.name);
            return pack === undefined ? [] : [{
                id: pack.id,
                name: pack.name,
                ...(pack.description === undefined ? {} : {description: pack.description}),
                aliases: pack.aliases ?? {},
                symbols: Object.entries(pack.symbols).map(([symbolId, fileName]) => ({
                    symbolId,
                    fileName,
                    previewPath: previewPath(pack.id, symbolId),
                })),
            }];
        });
}

export function resolveSymbolPackAsset(packId: string, symbolId: string): {path: string; fileName: string} | undefined {
    if (!PACK_ID.test(packId) || !SYMBOL_ID.test(symbolId)) return undefined;
    const pack = readManifest(packId);
    const fileName = pack?.symbols[symbolId];
    if (fileName === undefined || fileName.includes("/") || fileName.includes("\\")) return undefined;
    const resolved = path.resolve(ASSETS_ROOT, packId, fileName);
    const packRoot = path.resolve(ASSETS_ROOT, packId);
    if (!resolved.startsWith(`${packRoot}${path.sep}`)) return undefined;
    try {
        const stat = fs.statSync(resolved);
        if (!stat.isFile()) return undefined;
        return {path: resolved, fileName};
    } catch {
        return undefined;
    }
}
