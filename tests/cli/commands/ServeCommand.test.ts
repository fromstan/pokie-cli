import type {PokieDevServerHandling, PokieGame} from "@fromstan/pokie-core";
import {ServeCommand} from "../../../cli/commands/ServeCommand.js";

const game = {} as PokieGame;
const noProject = {resolve: async () => undefined};

function fakeServer(): PokieDevServerHandling {
    return {
        start: async () => ({host: "127.0.0.1", port: 4567}),
        stop: async () => undefined,
    };
}

function silentProcess(): NodeJS.Process {
    return {once: () => undefined} as unknown as NodeJS.Process;
}

describe("ServeCommand package mode selection", () => {
    it.each([
        ["a valid-looking mode", ["game", "--mode", "base"]],
        ["an unknown mode", ["game", "--mode", "nope"]],
    ])("rejects %s on a game package before loading it", async (_label, args) => {
        const loadGame = jest.fn(async () => game);
        const createServer = jest.fn(() => fakeServer());
        const command = new ServeCommand(loadGame, createServer, undefined, noProject, undefined, silentProcess());

        await expect(command.run(args)).rejects.toThrow(
            /--mode selects a mode from a native outcome-library bundle only\. A game package's bet mode is chosen in the client UI; omit --mode when serving a package\./,
        );
        expect(loadGame).not.toHaveBeenCalled();
        expect(createServer).not.toHaveBeenCalled();
    });

    it("rejects repeated --mode before resolving the source", async () => {
        const loadGame = jest.fn(async () => game);
        const createServer = jest.fn(() => fakeServer());
        const resolveProject = {resolve: jest.fn(async () => undefined)};
        const command = new ServeCommand(loadGame, createServer, undefined, resolveProject, undefined, silentProcess());

        await expect(command.run(["library", "--mode", "base", "--mode", "ante"])).rejects.toThrow(
            /--mode can only be specified once\./,
        );
        expect(resolveProject.resolve).not.toHaveBeenCalled();
        expect(loadGame).not.toHaveBeenCalled();
        expect(createServer).not.toHaveBeenCalled();
    });
});
