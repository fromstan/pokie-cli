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

const longBlueprint = {
    ...blueprint,
    info: {id: "studio-long-free-games", name: "Studio Long Free Games", version: "1.0.0"},
    mechanics: {freeGames: {scatterSymbol: "K", awardsByCount: {3: 10}, maxFreeGames: 50}},
};

const neverBlueprint = {
    ...blueprint,
    info: {id: "studio-never-free-games", name: "Studio Never Free Games", version: "1.0.0"},
    reelStrips: [["A"], ["A"], ["A"]],
    mechanics: {freeGames: {scatterSymbol: "K", awardsByCount: {3: 10}, maxFreeGames: 20}},
};

describe("Studio Play composite free-games rounds", () => {
    let workDir: string;
    let packageDir: string;
    let longPackageDir: string;
    let neverPackageDir: string;

    async function build(name: string, design: typeof blueprint): Promise<string> {
        const blueprintPath = path.join(workDir, `${name}.blueprint.json`);
        const packagePath = path.join(workDir, name);
        fs.writeFileSync(blueprintPath, JSON.stringify(design));
        const exitCode = await new BuildCommand("test", undefined, undefined, undefined, undefined, undefined, CORE_ROOT).run([
            blueprintPath,
            "--target",
            "tsPackage",
            "--out",
            packagePath,
        ]);
        expect(exitCode).toBe(0);
        return packagePath;
    }

    beforeAll(async () => {
        workDir = fs.mkdtempSync(path.join(os.tmpdir(), "pokie-studio-composite-free-games-"));
        packageDir = await build("package", blueprint);
        longPackageDir = await build("long-package", longBlueprint);
        neverPackageDir = await build("never-package", neverBlueprint);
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

    it("settles a long free-games round without retaining quadratic history", async () => {
        const service = new StudioPlayService();
        const created = await service.newSession(longPackageDir, "long-free-games");
        expect(created.status).toBe("ok");
        if (created.status !== "ok") return;

        const started = Date.now();
        const spun = await service.spin(created.session.sessionId, "spin", 1, "base", {
            requestId: "studio-long-free-games",
            delivery: "composite",
        });
        expect(spun.status).toBe("ok");
        if (spun.status !== "ok") return;

        const elapsed = Date.now() - started;
        expect(spun.session.logicalRound?.status).toBe("completed");
        expect(spun.session.logicalRound?.cursor).toBeGreaterThan(40);
        expect(spun.session.freeGamesNum).toBe(spun.session.freeGamesSum);
        // The unbounded history took more than a minute and multiple gigabytes; the compacted
        // retention keeps this in the low single-digit seconds. Leave generous headroom for CI.
        expect(elapsed).toBeLessThan(45000);
        await service.reset();
    }, 60000);

    it("lets cancellation interrupt a scenario search instead of starving the event loop", async () => {
        const service = new StudioPlayService(undefined, undefined, "test", undefined, undefined, 2000);
        const created = await service.newSession(neverPackageDir, "cancel-search");
        expect(created.status).toBe("ok");
        if (created.status !== "ok") return;

        const controller = new AbortController();
        let timerFired = false;
        const timer = setTimeout(() => {
            timerFired = true;
            controller.abort();
        }, 25);
        const started = Date.now();
        const result = await service.findFreeGamesWin(created.session.sessionId, {signal: controller.signal});
        clearTimeout(timer);

        expect(timerFired).toBe(true);
        expect(result.status).toBe("cancelled");
        expect(Date.now() - started).toBeLessThan(5000);
        await service.reset();
    }, 20000);
});
