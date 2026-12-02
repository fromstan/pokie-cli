import {isSpinOperationLeasing, type SpinCommandResult, type SpinOperationRecord} from "@fromstan/pokie-core";
import {createLocalDevServerSettlement} from "../../../cli/commands/internal/createLocalDevServerSettlement.js";

function playedResult(overrides: Record<string, unknown> = {}): SpinCommandResult {
    return {
        status: "played",
        sessionId: "session-1",
        requestId: "request-1",
        credits: 999,
        win: 1,
        stake: 1,
        version: 2,
        state: {logicalRound: {id: "round-1"}} as never,
        previousState: {} as never,
        audit: {deliveries: [{marker: "large replay payload"}]} as never,
        ...overrides,
    } as SpinCommandResult;
}

function operationRecord(requestId: string, checkpoint: SpinOperationRecord["checkpoint"]): SpinOperationRecord {
    return {
        sessionId: "session-1",
        requestId,
        attemptId: "attempt-1",
        debitTransactionId: "debit-1",
        creditTransactionId: "credit-1",
        stakeAmount: 1,
        expectedVersion: 1,
        checkpoint,
        startedAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
    };
}

describe("createLocalDevServerSettlement", () => {
    it("retains the retry envelope but drops only the optional replay audit", async () => {
        const settlement = createLocalDevServerSettlement();
        const result = playedResult();

        await settlement.idempotencyRepository.save("session-1", "request-1", result);

        const loaded = (await settlement.idempotencyRepository.load("session-1", "request-1")) as Extract<SpinCommandResult, {status: "played"}>;
        expect(loaded).toMatchObject({status: "played", sessionId: "session-1", requestId: "request-1", credits: 999, win: 1, state: result.state, previousState: {}});
        expect(loaded.audit).toBeUndefined();
        // Saving must not mutate the caller's own live response, which still includes its new audit.
        expect(result.audit).toBeDefined();
    });

    it("keeps loadRound scoped to the retained compact delivery", async () => {
        const settlement = createLocalDevServerSettlement();
        await settlement.idempotencyRepository.save("session-1", "request-1", playedResult());
        await settlement.idempotencyRepository.save("session-1", "request-2", playedResult({requestId: "request-2", credits: 998, state: {logicalRound: {id: "round-1"}} as never}));

        const loaded = (await settlement.idempotencyRepository.loadRound?.("session-1", "round-1")) as Extract<SpinCommandResult, {status: "played"}>;
        expect(loaded).toMatchObject({requestId: "request-2", credits: 998});
        expect(loaded.audit).toBeUndefined();
    });

    it("prunes operation-log records once they reach a terminal checkpoint", async () => {
        const settlement = createLocalDevServerSettlement();

        await settlement.spinOperationLog.record(operationRecord("request-1", "started"));
        expect(await settlement.spinOperationLog.load("session-1", "request-1")).toMatchObject({checkpoint: "started"});
        await settlement.spinOperationLog.record(operationRecord("request-1", "settled"));
        expect(await settlement.spinOperationLog.load("session-1", "request-1")).toMatchObject({checkpoint: "settled"});

        await settlement.spinOperationLog.record(operationRecord("request-1", "committed"));
        expect(await settlement.spinOperationLog.load("session-1", "request-1")).toBeUndefined();
        expect(await settlement.spinOperationLog.listIncomplete()).toEqual([]);
    });

    it("prunes compensated records and keeps the in-memory leasing implementation available", async () => {
        const settlement = createLocalDevServerSettlement();
        expect(isSpinOperationLeasing(settlement.spinOperationLog)).toBe(true);

        await settlement.spinOperationLog.record(operationRecord("request-2", "started"));
        await settlement.spinOperationLog.record(operationRecord("request-2", "compensated"));

        expect(await settlement.spinOperationLog.load("session-1", "request-2")).toBeUndefined();
        await expect(settlement.spinOperationLog.listIncomplete()).resolves.toEqual([]);
    });
});
