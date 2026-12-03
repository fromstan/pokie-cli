import type {SessionCommand} from "@fromstan/pokie-core";
import type {StorageLike} from "./sessionStorage.js";

export type RetainedRound = {requestId: string; bet?: number; mode?: string} &
    Pick<SessionCommand, "delivery" | "roundId" | "continuation">;

export type RetainedRoundRead = {
    readonly pendingRound?: RetainedRound;
    readonly discarded?: Error;
};

// A retained identity is the client's only way to retry a round whose outcome is unknown (a failed
// or interrupted spin). A corrupt entry can never be replayed -- there is no usable request id -- but
// treating it as a boot failure would lock the player out of the UI with only an endlessly failing
// Retry action. Discard it instead and let the caller surface the warning.
export function readRetainedRound(storage: StorageLike, key: string): RetainedRoundRead | undefined {
    const retained = storage.getItem(key);
    if (retained === null) {
        return undefined;
    }
    try {
        const parsed = JSON.parse(retained) as RetainedRound | null;
        if (
            !parsed ||
            typeof parsed.requestId !== "string" || !parsed.requestId ||
            (parsed.bet !== undefined && (!Number.isFinite(parsed.bet) || parsed.bet < 0)) ||
            (parsed.mode !== undefined && typeof parsed.mode !== "string")
        ) {
            throw new Error("The retained round identity has no usable request id or contains invalid fields.");
        }
        // Older builds could retain a composite request. The client now finishes a whole round
        // through the stepwise endpoint, so never replay the fragile composite request.
        return {pendingRound: parsed.delivery === "composite" ? {...parsed, delivery: "stepwise"} : parsed};
    } catch (error) {
        storage.removeItem(key);
        return {discarded: error instanceof Error ? error : new Error(String(error))};
    }
}
