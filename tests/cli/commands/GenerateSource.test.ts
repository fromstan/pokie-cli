import fs from "fs";
import os from "os";
import path from "path";
import {GenerateCommand} from "../../../cli/commands/GenerateCommand.js";

describe("GenerateCommand source diagnostics", () => {
    const blueprintPath = path.join(__dirname, "..", "fixtures", "sample-slot.blueprint.json");

    it("names a Blueprint as a non-runnable source and points at the package build", async () => {
        await expect(
            new GenerateCommand("2.0.0").run([blueprintPath, "--sample", "5", "--seed", "source-check", "--out", "unused.json"]),
        ).rejects.toThrow(/not a runnable game package \(found Game Blueprint\).*pokie build .*--target tsPackage/);
    });

    it("reports an unrecognized file instead of treating it as a package directory", async () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-generate-malformed-"));
        const malformed = path.join(directory, "not-a-project.json");
        fs.writeFileSync(malformed, "{bad");
        try {
            await expect(
                new GenerateCommand("2.0.0").run([malformed, "--sample", "5", "--seed", "x", "--out", "unused.json"]),
            ).rejects.toThrow(/is not a recognized POKIE project file/);
        } finally {
            fs.rmSync(directory, {recursive: true, force: true});
        }
    });

    it("reports a missing source path instead of leaking package.json ENOENT", async () => {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-generate-missing-"));
        try {
            await expect(
                new GenerateCommand("2.0.0").run([path.join(directory, "missing.json"), "--sample", "5", "--seed", "x", "--out", "unused.json"]),
            ).rejects.toThrow(/does not exist\. Check the path/);
        } finally {
            fs.rmSync(directory, {recursive: true, force: true});
        }
    });
});
