import fs from "fs";
import os from "os";
import path from "path";
import {assertNoSymlinkedExchangeFiles} from "../../../cli/commands/internal/assertNoSymlinkedExchangeFiles.js";

describe("assertNoSymlinkedExchangeFiles", () => {
    let root: string;
    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-exchange-symlink-"));
    });
    afterEach(() => {
        fs.rmSync(root, {recursive: true, force: true});
    });

    it("rejects a symlinked exchange file", () => {
        const target = path.join(root, "real.xlsx");
        const link = path.join(root, "link.xlsx");
        fs.writeFileSync(target, "x");
        fs.symlinkSync(target, link);

        expect(() => assertNoSymlinkedExchangeFiles(link, "PAR workbook")).toThrow(
            `"${link}" is a symbolic link. PAR workbook import reads only regular files; pass the real file path instead.`,
        );
    });

    it("rejects a symlinked entry inside an exchange directory", () => {
        const source = path.join(root, "stake");
        const outside = path.join(root, "outside.json");
        fs.mkdirSync(source);
        fs.writeFileSync(outside, "{}");
        fs.symlinkSync(outside, path.join(source, "pokie-info.json"));

        expect(() => assertNoSymlinkedExchangeFiles(source, "Stake Engine export")).toThrow(
            `"${path.join(source, "pokie-info.json")}" is a symbolic link inside the Stake Engine export source.`,
        );
    });

    it("accepts regular files, regular directories and missing paths", () => {
        const source = path.join(root, "stake");
        fs.mkdirSync(source);
        fs.writeFileSync(path.join(source, "pokie-info.json"), "{}");

        expect(() => assertNoSymlinkedExchangeFiles(source, "Stake Engine export")).not.toThrow();
        expect(() => assertNoSymlinkedExchangeFiles(path.join(root, "missing"), "PAR workbook")).not.toThrow();
    });
});
