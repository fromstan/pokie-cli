import type {SessionResponse} from "../../../cli/client/types.js";
import {deriveVideoSlotWinPresentation} from "../../../cli/client/roundPresentation.js";

function response(overrides: Record<string, unknown>): SessionResponse {
    return {
        sessionId: "session",
        game: {id: "game", name: "Game", version: "1.0.0"},
        credits: 1000,
        ...overrides,
    } as unknown as SessionResponse;
}

describe("standalone player round win presentation", () => {
    it("shows the current screen win and the whole paid-round win separately for a feature round", () => {
        const stepScoped = response({
            credits: 1009,
            logicalRound: {
                status: "completed",
                roundId: "round",
                cursor: 5,
                entry: {bet: 1},
                totalWin: 10,
                totalPayout: 10,
                subrounds: [{id: "round:0"}, {id: "round:1"}, {id: "round:2"}, {id: "round:3"}, {id: "round:4"}],
                currentStep: {index: 4, screen: [["A"]], totalWin: 5, wins: []},
            },
        });

        expect(deriveVideoSlotWinPresentation(stepScoped, 1)).toEqual({
            totalWin: 5,
            totalWinLabel: "Win on this screen",
            roundWin: 10,
            payoutMultiplier: 5,
            payoutMultiplierLabel: "Screen win multiplier (× bet)",
        });
    });

    it("keeps the ordinary labels when the logical round has only one screen", () => {
        const singleStep = response({
            logicalRound: {
                status: "completed",
                roundId: "round",
                cursor: 1,
                entry: {bet: 1},
                totalWin: 5,
                totalPayout: 5,
                subrounds: [{id: "round:0"}],
                currentStep: {index: 0, screen: [["A"]], totalWin: 5, wins: []},
            },
        });

        expect(deriveVideoSlotWinPresentation(singleStep, 1)).toEqual({totalWin: 5, payoutMultiplier: 5});
    });

    it("keeps legacy responses working from their own totalWin and bet", () => {
        expect(deriveVideoSlotWinPresentation(response({totalWin: 3, bet: 2}), undefined)).toEqual({
            totalWin: 3,
            payoutMultiplier: 1.5,
        });
        expect(deriveVideoSlotWinPresentation(response({totalWin: 3}), 2)).toEqual({
            totalWin: 3,
            payoutMultiplier: 1.5,
        });
    });

    it("keeps a zero-win final screen while the paid round still has a positive total", () => {
        const zeroScreen = response({
            logicalRound: {
                status: "completed",
                roundId: "round",
                cursor: 2,
                entry: {bet: 1},
                totalWin: 10,
                totalPayout: 10,
                subrounds: [{id: "round:0"}, {id: "round:1"}],
                currentStep: {index: 1, screen: [["A"]], totalWin: 0, wins: []},
            },
        });

        expect(deriveVideoSlotWinPresentation(zeroScreen, 1)).toMatchObject({
            totalWin: 0,
            totalWinLabel: "Win on this screen",
            roundWin: 10,
            payoutMultiplier: 0,
            payoutMultiplierLabel: "Screen win multiplier (× bet)",
        });
    });

    it("keeps the paid-round total for a cascade with several stages in one accepted subround", () => {
        const cascade = response({
            stages: [{screen: [["A"]]}, {screen: [["B"]]}],
            logicalRound: {
                status: "pending",
                roundId: "round",
                cursor: 1,
                entry: {bet: 1},
                totalWin: 7,
                totalPayout: 7,
                subrounds: [{id: "round:0"}],
                currentStep: {index: 0, screen: [["A"]], totalWin: 5, wins: []},
            },
        });

        expect(deriveVideoSlotWinPresentation(cascade, 1)).toMatchObject({
            totalWin: 5,
            totalWinLabel: "Win on this screen",
            roundWin: 7,
            payoutMultiplier: 5,
            payoutMultiplierLabel: "Screen win multiplier (× bet)",
        });

        const finalLosingStage = response({
            stages: [{screen: [["A"]]}, {screen: [["B"]]}],
            logicalRound: {
                status: "completed",
                roundId: "round",
                cursor: 1,
                entry: {bet: 1},
                totalWin: 7,
                totalPayout: 7,
                subrounds: [{id: "round:0"}],
                currentStep: {index: 2, screen: [["B"]], totalWin: 0, wins: []},
            },
        });
        expect(deriveVideoSlotWinPresentation(finalLosingStage, 1)).toMatchObject({
            totalWin: 0,
            totalWinLabel: "Win on this screen",
            roundWin: 7,
            payoutMultiplier: 0,
            payoutMultiplierLabel: "Screen win multiplier (× bet)",
        });
    });

    it("uses the charged stake for the displayed multiplier when a bet mode adds cost", () => {
        const ante = response({
            totalWin: 6,
            bet: 1,
            chargedBetModeId: "ante",
            logicalRound: {
                status: "completed",
                roundId: "round",
                cursor: 1,
                entry: {bet: 1, mode: "ante"},
                totalStake: 1.5,
                totalWin: 6,
                totalPayout: 6,
                subrounds: [{id: "round:0"}],
                currentStep: {index: 0, screen: [["A"]], totalWin: 6, wins: []},
            },
        });

        expect(deriveVideoSlotWinPresentation(ante, 1, 1.5)).toMatchObject({totalWin: 6, payoutMultiplier: 4});
        expect(deriveVideoSlotWinPresentation(ante, 1)).toMatchObject({totalWin: 6, payoutMultiplier: 6});
    });

    it("does not invent a multiplier for a zero entry bet", () => {
        const zeroBet = response({
            logicalRound: {
                status: "pending",
                roundId: "round",
                cursor: 2,
                entry: {bet: 0},
                totalWin: 5,
                totalPayout: 0,
                subrounds: [{id: "round:0"}, {id: "round:1"}],
                currentStep: {index: 1, screen: [["A"]], totalWin: 5, wins: []},
            },
        });

        expect(deriveVideoSlotWinPresentation(zeroBet, undefined).payoutMultiplier).toBeUndefined();
    });
});
