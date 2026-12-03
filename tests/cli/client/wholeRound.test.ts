import {completeWholeRound} from "../../../cli/client/wholeRound.js";
import type {SessionResponse} from "../../../cli/client/types.js";

function response(status: "pending" | "completed", cursor: number, roundId = "round-1"): SessionResponse {
    return {
        sessionId: "session-1",
        game: {id: "game", name: "Game", version: "1.0.0"},
        credits: 1000,
        logicalRound: {status, cursor, roundId} as never,
    };
}

describe("completeWholeRound", () => {
    it("advances the stepwise cursor until the logical round is completed", async () => {
        const calls: Array<{roundId: string; cursor: number}> = [];
        const result = await completeWholeRound(response("pending", 1), async (continuation) => {
            calls.push(continuation);
            return calls.length === 1 ? response("pending", 2) : response("completed", 3);
        });

        expect(calls).toEqual([{roundId: "round-1", cursor: 1}, {roundId: "round-1", cursor: 2}]);
        expect(result.logicalRound?.status).toBe("completed");
    });

    it("returns a non-pending response without making another request", async () => {
        const step = jest.fn();
        const initial = response("completed", 5);
        await expect(completeWholeRound(initial, step)).resolves.toBe(initial);
        expect(step).not.toHaveBeenCalled();
    });

    it("rejects a continuation that does not advance", async () => {
        await expect(completeWholeRound(response("pending", 4), async () => response("pending", 4)))
            .rejects.toThrow(/did not advance/);
    });

    it("rejects a round that exceeds the step budget", async () => {
        let cursor = 0;
        await expect(completeWholeRound(response("pending", 0), async () => response("pending", ++cursor), 3))
            .rejects.toThrow(/did not finish within 3 steps/);
    });
});
