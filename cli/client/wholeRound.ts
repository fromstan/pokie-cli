import type {SessionResponse} from "./types.js";

export type WholeRoundContinuation = {readonly roundId: string; readonly cursor: number};
export type WholeRoundStep = (continuation: WholeRoundContinuation) => Promise<SessionResponse>;

// The local dev server's single-request "composite" delivery can stall on feature rounds (free
// games/retriggers) even though the same logical round advances correctly one step at a time. The
// browser client therefore uses the proven stepwise endpoint repeatedly for "Whole paid round":
// each response carries the next cursor, and the loop finishes only when the ledger says completed.
// This keeps one user action while never asking the server to execute the fragile composite path.
export async function completeWholeRound(initial: SessionResponse, step: WholeRoundStep, maxSteps = 10000): Promise<SessionResponse> {
    let current = initial;
    let steps = 0;
    while (current.logicalRound?.status === "pending") {
        if (steps >= maxSteps) throw new Error(`The whole paid round did not finish within ${maxSteps} steps. Retry the round.`);
        const round = current.logicalRound;
        if (typeof round.roundId !== "string" || !Number.isInteger(round.cursor) || round.cursor < 0) {
            throw new Error("The whole paid round returned an invalid continuation cursor. Retry the round.");
        }
        const next = await step({roundId: round.roundId, cursor: round.cursor});
        if (next.logicalRound?.status === "pending" && next.logicalRound.roundId === round.roundId && next.logicalRound.cursor <= round.cursor) {
            throw new Error("The whole paid round did not advance. Retry the round.");
        }
        current = next;
        steps += 1;
    }
    return current;
}
