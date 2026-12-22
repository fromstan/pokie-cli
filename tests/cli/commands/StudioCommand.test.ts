import path from "path";
import {StudioCommand} from "../../../cli/commands/StudioCommand.js";
import type {StudioServerHandling} from "@fromstan/pokie-studio";

describe("StudioCommand symbol artwork packs", () => {
    it("forwards the CLI-owned pack root instead of the core package root", async () => {
        let received: {symbolPackRoot?: string} | undefined;
        const server: StudioServerHandling = {
            start: jest.fn().mockResolvedValue({host: "127.0.0.1", port: 0}),
            stop: jest.fn().mockResolvedValue(undefined),
        };
        const symbolPackRoot = path.join(process.cwd(), "assets", "symbol-packs");
        const command = new StudioCommand("2.0.0", process.cwd(), {
            createServer: (options) => {
                received = options;
                return server;
            },
            openBrowser: () => undefined,
            studioRoot: path.join(process.cwd(), "cli/studio-client"),
            symbolPackRoot,
        });

        await command.run(["--no-open", "--port", "0"]);

        expect(received?.symbolPackRoot).toBe(symbolPackRoot);
        expect(received?.pokiePackageRoot).toBe(process.cwd());
    });
});

describe("StudioCommand startup diagnostics", () => {
    it("turns a busy Studio port into an actionable --port diagnostic", async () => {
        const addressInUse = Object.assign(new Error("listen EADDRINUSE: address already in use 127.0.0.1:3200"), {
            code: "EADDRINUSE",
            address: "127.0.0.1",
            port: 3200,
        });
        const server: StudioServerHandling = {
            start: jest.fn().mockRejectedValue(addressInUse),
            stop: jest.fn().mockResolvedValue(undefined),
        };
        const command = new StudioCommand("2.0.0", process.cwd(), {
            createServer: () => server,
            openBrowser: () => undefined,
            studioRoot: path.join(process.cwd(), "cli/studio-client"),
        });

        await expect(command.run(["--no-open", "--port", "3200"])).rejects.toThrow(
            "POKIE Studio could not listen on 127.0.0.1:3200 because that address is already in use. " +
                "Stop the process using it, or retry with --port <number> (or --port 0 for an available port).",
        );
        expect(server.stop).not.toHaveBeenCalled();
    });

    it("rejects an empty --host instead of turning the loopback default into all interfaces", async () => {
        const createServer = jest.fn();
        const command = new StudioCommand("2.0.0", process.cwd(), {
            createServer,
            openBrowser: () => undefined,
            studioRoot: path.join(process.cwd(), "cli/studio-client"),
        });

        await expect(command.run(["--no-open", "--host="])).rejects.toThrow("--host requires a non-empty host.");
        expect(createServer).not.toHaveBeenCalled();
    });

    it("rejects a port above the TCP range before creating a server", async () => {
        const createServer = jest.fn();
        const command = new StudioCommand("2.0.0", process.cwd(), {
            createServer,
            openBrowser: () => undefined,
            studioRoot: path.join(process.cwd(), "cli/studio-client"),
        });

        await expect(command.run(["--no-open", "--port", "70000"])).rejects.toThrow(
            "--port must be an integer between 0 and 65535.",
        );
        expect(createServer).not.toHaveBeenCalled();
    });
});
