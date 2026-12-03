import fs from "fs";
import os from "os";
import path from "path";
import {BuildCommand} from "../../cli/commands/BuildCommand.js";
import {StudioPlayService} from "../../server/runtime/StudioPlayService.js";
import {CORE_ROOT} from "../testUtils/offlinePokieDependencyOverride.js";

const blueprint = {
    info: {id: "studio-composite-free-games", name: "Studio Composite Free Games", version: "1.0.0"},
    reels: 3,
    rows: 1,
    symbols: ["A", "K"],
    paytable: {K: {3: 1}},
    wilds: ["A"],
    scatters: ["K"],
    reelStrips: [["K"], ["K"], ["K"]],
    availableBets: [1],
    mechanics: {freeGames: {scatterSymbol: "K", awardsByCount: {3: 2}, maxFreeGames: 4}},
    betModes: [
        {id: "base", label: "Base", runtimeType: "base", isDefault: true},
        {id: "buy", label: "Buy", runtimeType: "buyFeature", costMultiplier: 10, forcedFreeGames: 2},
    ],
};

describe("Studio Play composite free-games rounds", () => {
    let workDir: string;
    let packageDir: string;

    beforeAll(async () => {
        workDir = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-studio-composite-free-games-"));
        const blueprintPath = path.join(workDir, "game.blueprint.json");
        packageDir = path.join(workDir, "package");
        fs.writeFileSync(blueprintPath, JSON.stringify(blueprint));
        const exitCode = await new BuildCommand("test", undefined, undefined, undefined, undefined, undefined, CORE_ROOT).run([
            blueprintPath,
            "--target",
            "tsPackage",
            "--out",
            packageDir,
        ]);
        expect(exitCode).toBe(0);
    }, 120000);

    afterAll(() => {
        fs.rmSync(workDir, {recursive: true, force: true});
    });

    it("settles a fresh composite Play round through the free-games subrounds", async () => {
        const service = new StudioPlayService();
        const created = await service.newSession(packageDir, "composite-free-games");
        expect(created.status).toBe("ok");
        if (created.status !== "ok") return;

        const spun = await service.spin(created.session.sessionId, "spin", 1, "base", {
            requestId: "studio-composite-free-games",
            delivery: "composite",
        });
        expect(spun.status).toBe("ok");
        if (spun.status !== "ok") return;

        expect(spun.session.logicalRound?.status).toBe("completed");
        expect(spun.session.logicalRound?.cursor).toBeGreaterThan(1);
        expect(spun.session.freeGamesNum).toBe(spun.session.freeGamesSum);
        expect(spun.session.credits).toBeGreaterThan(0);
        await service.reset();
    }, 60000);

    it("settles a pending triggered round for Find winning free games", async () => {
        const service = new StudioPlayService();
        const created = await service.newSession(packageDir, "find-free-games-win");
        expect(created.status).toBe("ok");
        if (created.status !== "ok") return;

        const found = await service.findFreeGames(created.session.sessionId);
        expect(found.status).toBe("ok");
        if (found.status !== "ok") return;
        expect(found.session.logicalRound?.status).toBe("pending");

        const winning = await service.findFreeGamesWin(created.session.sessionId);
        expect(winning.status).toBe("ok");
        if (winning.status !== "ok") return;
        expect(winning.scenario?.matched).toBe(true);
        expect(winning.session.logicalRound?.status).toBe("completed");
        expect(winning.session.freeGamesNum).toBe(winning.session.freeGamesSum);
        await service.reset();
    }, 60000);
});
