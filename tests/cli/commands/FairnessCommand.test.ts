import fs from "fs";
import os from "os";
import path from "path";
import {FairnessCommand} from "../../../cli/commands/FairnessCommand.js";

describe("FairnessCommand --out diagnostics", () => {
    let workDir: string;

    beforeEach(() => {
        workDir = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-fairness-out-"));
    });

    afterEach(() => {
        fs.rmSync(workDir, {recursive: true, force: true});
    });

    it("rejects a folder --out destination before attempting to write a commitment", async () => {
        const out = path.join(workDir, "folder.json");
        fs.mkdirSync(out);
        const writeFile = jest.fn();
        const command = new FairnessCommand(
            undefined,
            undefined,
            undefined,
            undefined,
            () => ({schemaVersion: 1, algorithmVersion: "pokie-fairness-hmac-sha256-v1", serverSeedHash: "sha256:x", issuedAt: new Date().toISOString()}),
            undefined,
            () => "correct horse battery staple",
            () => false,
            writeFile,
        );

        await expect(command.run(["seed-commit", "server-seed.txt", "--out", out, "--overwrite"])).rejects.toThrow(
            `"${out}" is a folder, not a file. Choose a different file path.`,
        );
        expect(writeFile).not.toHaveBeenCalled();
    });

    it("names a missing --out folder instead of leaking ENOENT", async () => {
        const out = path.join(workDir, "missing", "commitment.json");
        const writeFile = jest.fn();
        const command = new FairnessCommand(
            undefined,
            undefined,
            undefined,
            undefined,
            () => ({schemaVersion: 1, algorithmVersion: "pokie-fairness-hmac-sha256-v1", serverSeedHash: "sha256:x", issuedAt: new Date().toISOString()}),
            undefined,
            () => "correct horse battery staple",
            () => false,
            writeFile,
        );

        await expect(command.run(["seed-commit", "server-seed.txt", "--out", out])).rejects.toThrow(
            `Cannot write "${out}" because its folder "${path.dirname(out)}" does not exist.`,
        );
        expect(writeFile).not.toHaveBeenCalled();
    });

    it("names an output parent that cannot host a staging file", async () => {
        const out = path.join(workDir, "commitment.json");
        const writeFile = jest.fn(() => {
            throw Object.assign(new Error("ENOENT: no such file or directory, mkdtemp '/proc/.pokie-report-XXXXXX'"), {code: "ENOENT"});
        });
        const log = jest.spyOn(console, "log").mockImplementation(() => undefined);
        const command = new FairnessCommand(
            undefined,
            undefined,
            undefined,
            undefined,
            () => ({schemaVersion: 1, algorithmVersion: "pokie-fairness-hmac-sha256-v1", serverSeedHash: "sha256:x", issuedAt: new Date().toISOString()}),
            undefined,
            () => "correct horse battery staple",
            () => false,
            writeFile,
        );

        try {
            await expect(command.run(["seed-commit", "server-seed.txt", "--out", out])).rejects.toThrow(
                `Could not create "${out}" because its parent folder is missing or cannot hold a temporary file.`,
            );
        } finally {
            log.mockRestore();
        }
    });

    it("replaces a symlink itself on --overwrite without mutating its target", async () => {
        const seed = path.join(workDir, "server-seed.txt");
        fs.writeFileSync(seed, "correct horse battery staple");
        const target = path.join(workDir, "external.json");
        fs.writeFileSync(target, "KEEP");
        const out = path.join(workDir, "commitment.json");
        fs.symlinkSync(target, out);
        const log = jest.spyOn(console, "log").mockImplementation(() => undefined);

        try {
            await new FairnessCommand().run(["seed-commit", seed, "--out", out, "--overwrite"]);

            expect(fs.readFileSync(target, "utf8")).toBe("KEEP");
            expect(fs.lstatSync(out).isSymbolicLink()).toBe(false);
            expect(JSON.parse(fs.readFileSync(out, "utf8"))).toHaveProperty("serverSeedHash");
        } finally {
            log.mockRestore();
        }
    });

    it("refuses to replace the server seed with its own commitment", async () => {
        const seed = path.join(workDir, "server-seed.txt");
        fs.writeFileSync(seed, "correct horse battery staple");

        await expect(
            new FairnessCommand().run(["seed-commit", seed, "--out", seed, "--overwrite"]),
        ).rejects.toThrow(`Cannot write "${seed}" because it is also an input file.`);
        expect(fs.readFileSync(seed, "utf8")).toBe("correct horse battery staple");
    });

    it.each(["commit", "reveal"] as const)("refuses to overwrite an input commitment during %s", async verb => {
        const commitment = path.join(workDir, "commitment.json");
        const serverSeed = path.join(workDir, "server-seed.txt");
        fs.writeFileSync(serverSeed, "correct horse battery staple");
        const args =
            verb === "commit"
                ? ["commit", commitment, "--client-seed", "x", "--nonce", "0", "--source", workDir, "--mode", "base", "--out", commitment, "--overwrite"]
                : ["reveal", commitment, "--server-seed", serverSeed, "--source", workDir, "--out", serverSeed, "--overwrite"];

        await expect(new FairnessCommand().run(args)).rejects.toThrow(/because it is also an input file/);
    });

    it("refuses to replace an existing file inside the outcome-library source", async () => {
        const source = path.join(workDir, "library");
        fs.mkdirSync(source);
        const index = path.join(source, "index.json");
        fs.writeFileSync(index, "{}");

        await expect(
            new FairnessCommand().run([
                "commit", "missing.json", "--client-seed", "x", "--nonce", "0",
                "--source", source, "--mode", "base", "--out", index, "--overwrite",
            ]),
        ).rejects.toThrow(/would replace an existing file inside source/);
        expect(fs.readFileSync(index, "utf8")).toBe("{}");
    });

    it("turns an output permission failure into an actionable message", async () => {
        const seed = path.join(workDir, "server-seed.txt");
        fs.writeFileSync(seed, "correct horse battery staple");
        const writeFile = jest.fn(() => {
            throw Object.assign(new Error("permission denied"), {code: "EACCES"});
        });
        const command = new FairnessCommand(
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            () => false,
            writeFile,
        );

        await expect(
            command.run(["seed-commit", seed, "--out", path.join(workDir, "commitment.json")]),
        ).rejects.toThrow(/POKIE doesn't have permission to use/);
    });

    it("rejects a directory server seed file with a clear message", async () => {
        const seed = path.join(workDir, "seed-directory");
        fs.mkdirSync(seed);

        await expect(new FairnessCommand().run(["seed-commit", seed])).rejects.toThrow(
            `"${seed}": is not a regular file; provide a plain text file containing the server seed.`,
        );
    });

    it("treats a dangling --out symlink as occupied and never writes its target", async () => {
        const seed = path.join(workDir, "server-seed.txt");
        fs.writeFileSync(seed, "correct horse battery staple");
        const target = path.join(workDir, "external.json");
        const out = path.join(workDir, "dangling.json");
        fs.symlinkSync(target, out);
        const log = jest.spyOn(console, "log").mockImplementation(() => undefined);
        try {
            await expect(new FairnessCommand().run(["seed-commit", seed, "--out", out])).rejects.toThrow(
                `"${out}" already exists. Rerun with --overwrite to replace it.`,
            );
            expect(fs.existsSync(target)).toBe(false);
            expect(fs.readlinkSync(out)).toBe(target);
        } finally {
            log.mockRestore();
        }
    });
});
