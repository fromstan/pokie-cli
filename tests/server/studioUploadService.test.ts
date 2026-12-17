import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {StudioUploadService} from "../../server/home/StudioUploadService.js";

function tempRoot(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), "pokie-upload-service-test-"));
}

describe("StudioUploadService", () => {
    it("writes one uploaded file and returns its temporary path", () => {
        const root = tempRoot();
        const service = new StudioUploadService(root);
        const result = service.upload({
            uploadId: "upload-file-1",
            kind: "file",
            done: true,
            files: [{path: "design.json", dataBase64: Buffer.from("{}").toString("base64")}],
        });
        expect(result.status).toBe("selected");
        if (result.status !== "selected") return;
        expect(fs.readFileSync(result.path, "utf8")).toBe("{}");
        expect(result.path.startsWith(root)).toBe(true);
        fs.rmSync(root, {recursive: true, force: true});
    });

    it("rebuilds a directory tree and appends continuation chunks", () => {
        const root = tempRoot();
        const service = new StudioUploadService(root);
        const uploadId = "upload-dir-1234";
        const first = service.upload({
            uploadId,
            kind: "directory",
            directoryName: "my-game",
            done: false,
            files: [
                {path: "index.html", dataBase64: Buffer.from("<!doctype html>").toString("base64")},
                {path: "assets/data.bin", dataBase64: Buffer.from("abc").toString("base64")},
            ],
        });
        expect(first).toEqual({status: "pending"});
        const second = service.upload({
            uploadId,
            kind: "directory",
            directoryName: "my-game",
            done: true,
            files: [{path: "assets/data.bin", dataBase64: Buffer.from("def").toString("base64"), append: true}],
        });
        expect(second.status).toBe("selected");
        if (second.status !== "selected") return;
        expect(second.displayPath).toBe("my-game");
        expect(fs.readFileSync(path.join(second.path, "index.html"), "utf8")).toBe("<!doctype html>");
        expect(fs.readFileSync(path.join(second.path, "assets", "data.bin"), "utf8")).toBe("abcdef");
        fs.rmSync(root, {recursive: true, force: true});
    });

    it("rejects unsafe paths and invalid upload ids", () => {
        const root = tempRoot();
        const service = new StudioUploadService(root);
        expect(service.upload({
            uploadId: "../escape",
            kind: "file",
            done: true,
            files: [{path: "a.json", dataBase64: ""}],
        }).status).toBe("error");
        expect(service.upload({
            uploadId: "upload-safe-1234",
            kind: "file",
            done: true,
            files: [{path: "../outside.json", dataBase64: ""}],
        }).status).toBe("error");
        expect(fs.existsSync(path.join(root, "outside.json"))).toBe(false);
        fs.rmSync(root, {recursive: true, force: true});
    });
});
