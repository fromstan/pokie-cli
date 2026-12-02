import type {PokieDevServerHandling, PokieDevServerOptions, PokieGame} from "@fromstan/pokie-core";
import {DevCommand} from "../../../cli/commands/DevCommand.js";
import {ServeCommand} from "../../../cli/commands/ServeCommand.js";

function fakeServer(): PokieDevServerHandling {
    return {
        start: async () => ({host: "127.0.0.1", port: 4567}),
        stop: async () => undefined,
    };
}

function silentProcess(): NodeJS.Process {
    return {once: () => undefined} as unknown as NodeJS.Process;
}

const game = {} as PokieGame;
const noProject = {resolve: async () => undefined};

describe("local dev server retention wiring", () => {
    let log: jest.SpyInstance;

    beforeEach(() => {
        log = jest.spyOn(console, "log").mockImplementation(() => undefined);
    });

    afterEach(() => {
        log.mockRestore();
    });

    it("gives pokie serve bounded retry and reconciliation retention", async () => {
        let options: PokieDevServerOptions | undefined;
        const command = new ServeCommand(
            async () => game,
            (_game, serverOptions) => {
                options = serverOptions;
                return fakeServer();
            },
            undefined,
            noProject,
            undefined,
            silentProcess(),
        );

        await command.run(["game", "--port", "0"]);

        expect(options).toMatchObject({settlementGuarantee: "compensation"});
        expect(options?.idempotencyRepository).toBeDefined();
        expect(options?.spinOperationLog).toBeDefined();
    });

    it("gives pokie dev the same retention while keeping full session capture", async () => {
        let options: PokieDevServerOptions | undefined;
        const command = new DevCommand(
            async () => game,
            (_game, serverOptions) => {
                options = serverOptions;
                return fakeServer();
            },
            {
                createClientServer: fakeServer,
                clientRoot: "/tmp/client",
                waitForHealth: async () => undefined,
                openBrowser: () => undefined,
                process: silentProcess(),
                pokieVersion: "9.9.9-test",
            },
            undefined,
            noProject,
        );

        await command.run(["game", "--port", "0", "--client-port", "0", "--no-open"]);

        expect(options).toMatchObject({
            settlementGuarantee: "compensation",
            sessionCapturePolicyMode: "full",
            pokieVersion: "9.9.9-test",
        });
        expect(options?.idempotencyRepository).toBeDefined();
        expect(options?.spinOperationLog).toBeDefined();
    });
});
