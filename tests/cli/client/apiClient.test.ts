import {createSession, getSession, spin, type FetchLike} from "../../../cli/client/apiClient.js";

function response(value: unknown, status = 200): ReturnType<FetchLike> {
    return Promise.resolve({ok: true, status, json: () => Promise.resolve(value)});
}

describe("client session response validation", () => {
    it("rejects a created session without the promised core fields", async () => {
        await expect(createSession(() => response({sessionId: "s"}, 201), "http://api")).rejects.toThrow(
            /Session creation returned an invalid session response/,
        );
    });

    it("rejects a restored session with a non-string id", async () => {
        const fetchImpl: FetchLike = () => response({
            sessionId: 42,
            game: {id: "game", name: "Game", version: "1.0.0"},
            credits: 1000,
        });

        await expect(getSession(fetchImpl, "http://api", "s")).rejects.toThrow(
            /Session restore returned an invalid session response/,
        );
    });

    it("rejects a spin response that would corrupt the rendered session", async () => {
        await expect(spin(() => response({}), "http://api", "s", "round-1", 1, "base", undefined, {
            delivery: "stepwise",
            roundId: "round-1",
        })).rejects.toThrow(/Spin returned an invalid session response/);
    });

    it("accepts a complete session response", async () => {
        const session = {
            sessionId: "s",
            game: {id: "game", name: "Game", version: "1.0.0"},
            credits: 1000,
        };

        await expect(spin(() => response(session), "http://api", "s", "round-1", 1, "base")).resolves.toBe(session);
    });
});
