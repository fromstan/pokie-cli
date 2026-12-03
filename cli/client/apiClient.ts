import type {SessionCommand} from "@fromstan/pokie-core";
import type {SessionResponse} from "./types.js";

// The subset of the Fetch API this client needs — kept minimal and structurally compatible with
// the real global `fetch`, so tests can inject a trivial fake instead of needing a real network or
// jsdom.
export type FetchLike = (
    url: string,
    init?: {method?: string; headers?: Record<string, string>; body?: string},
) => Promise<{ok: boolean; status: number; json(): Promise<unknown>}>;

// Every serve endpoint promises the PokieDevSessionResponse core fields (sessionId/game/credits),
// whatever game-specific extras it adds. A 200 with anything else would leave the player holding a
// half-rendered, unusable session (e.g. "undefined" in the session-id box, then a TypeError while
// reading game.name), so reject it at the transport boundary with a readable error instead.
function parseSessionResponse(value: unknown, context: string): SessionResponse {
    if (typeof value !== "object" || value === null) {
        throw new Error(`${context} returned an invalid session response.`);
    }
    const candidate = value as {sessionId?: unknown; game?: unknown; credits?: unknown};
    const game = candidate.game as {id?: unknown; name?: unknown; version?: unknown} | null | undefined;
    if (
        typeof candidate.sessionId !== "string" || candidate.sessionId.length === 0 ||
        typeof game !== "object" || game === null ||
        typeof game.id !== "string" || typeof game.name !== "string" || typeof game.version !== "string" ||
        typeof candidate.credits !== "number" || !Number.isFinite(candidate.credits)
    ) {
        throw new Error(`${context} returned an invalid session response.`);
    }
    return value as SessionResponse;
}

export async function createSession(
    fetchImpl: FetchLike,
    apiBaseUrl: string,
    seed?: string | number,
): Promise<SessionResponse> {
    const body = seed === undefined ? undefined : JSON.stringify({seed});
    const response = await fetchImpl(`${apiBaseUrl}/sessions`, {
        method: "POST",
        headers: body === undefined ? undefined : {"Content-Type": "application/json"},
        body,
    });
    if (!response.ok) {
        throw new Error(`Failed to create a session (HTTP ${response.status}).`);
    }
    return parseSessionResponse(await response.json(), "Session creation");
}

export async function getSession(
    fetchImpl: FetchLike,
    apiBaseUrl: string,
    sessionId: string,
): Promise<{ok: boolean; body?: SessionResponse}> {
    const response = await fetchImpl(`${apiBaseUrl}/sessions/${encodeURIComponent(sessionId)}`);
    if (!response.ok) {
        if (response.status === 404) return {ok: false};
        const body = await safeJson(response) as {code?: string; error?: string} | undefined;
        throw new SessionCommandError(body?.code ?? "transport-error", body?.error ?? `Session restore failed (HTTP ${response.status}).`);
    }
    return {ok: true, body: parseSessionResponse(await response.json(), "Session restore")};
}

export async function spin(
    fetchImpl: FetchLike,
    apiBaseUrl: string,
    sessionId: string,
    requestId?: string,
    bet?: number,
    mode?: string,
    expectedSessionVersion?: number,
    logical: Pick<SessionCommand, "delivery" | "roundId" | "continuation" | "maxSubrounds"> = {},
): Promise<SessionResponse> {
    const payload: {requestId?: string; bet?: number; mode?: string; expectedSessionVersion?: number} & typeof logical = {...logical};
    if (requestId !== undefined) {
        payload.requestId = requestId;
    }
    if (bet !== undefined) {
        payload.bet = bet;
    }
    if (mode !== undefined) {
        payload.mode = mode;
    }
    if (expectedSessionVersion !== undefined) payload.expectedSessionVersion = expectedSessionVersion;
    const body = Object.keys(payload).length === 0 ? undefined : JSON.stringify(payload);
    const response = await fetchImpl(`${apiBaseUrl}/sessions/${encodeURIComponent(sessionId)}/spin`, {
        method: "POST",
        headers: body === undefined ? undefined : {"Content-Type": "application/json"},
        body,
    });
    if (!response.ok) {
        const errorBody = (await safeJson(response)) as {error?: string; code?: string; retryDisposition?: unknown; committedProgress?: {roundId: string; cursor: number; requestId: string; nextRequestId?: string}; committedSession?: SessionResponse} | undefined;
        throw new SessionCommandError(errorBody?.code ?? "transport-error", errorBody?.error ?? `Spin failed (HTTP ${response.status}).`, errorBody?.retryDisposition === "safe-to-retry" ? "safe-to-retry" : undefined, errorBody?.committedProgress, errorBody?.committedSession);
    }
    return parseSessionResponse(await response.json(), "Spin");
}

async function safeJson(response: {json(): Promise<unknown>}): Promise<unknown> {
    try {
        return await response.json();
    } catch {
        return undefined;
    }
}

export class SessionCommandError extends Error {
    constructor(public readonly code: string, message: string, public readonly retryDisposition?: "safe-to-retry", public readonly committedProgress?: {roundId: string; cursor: number; requestId: string; nextRequestId?: string}, public readonly committedSession?: SessionResponse) {
        super(`${code}: ${message}`);
        this.name = "SessionCommandError";
    }
}
