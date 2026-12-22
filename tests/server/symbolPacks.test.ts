import path from "path";

import {listSymbolPacks, resolveSymbolPackAsset} from "../../server/symbolPacks/symbolPacks.js";

const assetsRoot = path.resolve(process.cwd(), "assets", "symbol-packs");

describe("built-in symbol artwork packs", () => {
    test("lists the shipped set with every symbol and its preview path", () => {
        const packs = listSymbolPacks(assetsRoot);
        expect(packs.map((pack) => pack.id)).toContain("glossy-slot-set");
        const pack = packs.find((entry) => entry.id === "glossy-slot-set")!;
        expect(pack.symbols).toHaveLength(21);
        expect(pack.symbols.map((symbol) => symbol.symbolId)).toEqual(expect.arrayContaining(["A", "W", "SCATTER", "CHERRY", "DIAMOND"]));
        expect(pack.aliases).toEqual(expect.objectContaining({W: ["WILD"], SCATTER: ["S", "BONUS"]}));
        expect(pack.symbols[0]!.previewPath).toBe(`/api/symbol-packs/glossy-slot-set/${encodeURIComponent(pack.symbols[0]!.symbolId)}`);
    });

    test("resolves a shipped image and rejects unknown or escaping ids", () => {
        const asset = resolveSymbolPackAsset(assetsRoot, "glossy-slot-set", "DIAMOND");
        expect(asset?.fileName).toBe("DIAMOND.png");
        expect(asset?.path.endsWith(path.join("glossy-slot-set", "DIAMOND.png"))).toBe(true);
        expect(resolveSymbolPackAsset(assetsRoot, "glossy-slot-set", "CHERRY;rm")).toBeUndefined();
        expect(resolveSymbolPackAsset(assetsRoot, "../glossy-slot-set", "A")).toBeUndefined();
        expect(resolveSymbolPackAsset(assetsRoot, "glossy-slot-set", "MISSING")).toBeUndefined();
    });

    test("returns no packs for a missing assets root", () => {
        expect(listSymbolPacks(path.join(assetsRoot, "does-not-exist"))).toEqual([]);
    });
});
