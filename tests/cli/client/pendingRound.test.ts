import {readRetainedRound} from "../../../cli/client/pendingRound.js";
import type {StorageLike} from "../../../cli/client/sessionStorage.js";

function storage(value?: string): StorageLike & {values: Map<string, string>} {
    const values = new Map<string, string>();
    if (value !== undefined) values.set("pending", value);
    return {
        values,
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, next) => {
            values.set(key, next);
        },
        removeItem: (key) => {
            values.delete(key);
        },
    };
}

describe("retained round identity", () => {
    it("is absent when nothing was retained", () => {
        expect(readRetainedRound(storage(), "pending")).toBeUndefined();
    });

    it("reads a complete retained identity", () => {
        const retained = {requestId: "round-1", bet: 1, mode: "base", delivery: "stepwise", roundId: "round-1"};

        expect(readRetainedRound(storage(JSON.stringify(retained)), "pending")).toEqual({pendingRound: retained});
    });

    it("upgrades an older composite request to the stepwise endpoint", () => {
        const retained = {requestId: "round-1", bet: 1, mode: "base", delivery: "composite", roundId: "round-1"};

        expect(readRetainedRound(storage(JSON.stringify(retained)), "pending")).toEqual({
            pendingRound: {...retained, delivery: "stepwise"},
        });
    });

    it.each([
        ["malformed JSON", "{bad"],
        ["null", "null"],
        ["an array", "[]"],
        ["a missing request id", JSON.stringify({bet: 1})],
        ["an empty request id", JSON.stringify({requestId: ""})],
        ["a non-string request id", JSON.stringify({requestId: 7})],
        ["a negative bet", JSON.stringify({requestId: "round-1", bet: -1})],
        ["a non-string mode", JSON.stringify({requestId: "round-1", mode: 7})],
    ])("discards %s instead of locking the player out", (_label, raw) => {
        const memory = storage(raw);

        const result = readRetainedRound(memory, "pending");

        expect(result?.pendingRound).toBeUndefined();
        expect(result?.discarded).toBeInstanceOf(Error);
        expect(memory.values.has("pending")).toBe(false);
    });
});
