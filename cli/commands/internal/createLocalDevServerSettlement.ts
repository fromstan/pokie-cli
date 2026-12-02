import {
    InMemoryIdempotencyRepository,
    InMemorySpinOperationLog,
    type PokieDevServerOptions,
    type SpinCommandResult,
    type SpinOperationRecord,
} from "@fromstan/pokie-core";

type LocalDevSettlement = Required<Pick<PokieDevServerOptions, "idempotencyRepository" | "spinOperationLog">>;

// Each accepted requestId keeps a full replay audit recording and a terminal operation-log record.
// Both embed the growing logical-round state: for a long free-games round their retained history is
// quadratic in the number of steps, and the operation log keeps one more copy per step. A 50-spin
// free-games round is enough to take the local server from tens of megabytes to multiple gigabytes and
// make a composite spin look like it hung. `serve`/`dev` are local reference tools, not audit archives:
// keep the idempotent result itself (a dropped response can still be retried safely) but omit the
// optional historical replay audit, and prune operation records once they reach a terminal checkpoint.
// The response to the live request still carries its own audit; only the retained copies are compacted.
// Core's SpinOperationLog contract explicitly permits pruning resolved records.
export function createLocalDevServerSettlement(): LocalDevSettlement {
    return {
        idempotencyRepository: new LocalDevIdempotencyRepository(),
        spinOperationLog: new PruningSpinOperationLog(),
    };
}

class LocalDevIdempotencyRepository extends InMemoryIdempotencyRepository<SpinCommandResult> {
    public override save(sessionId: string, requestId: string, result: SpinCommandResult): Promise<void> {
        return super.save(sessionId, requestId, withoutRetainedAudit(result));
    }
}

class PruningSpinOperationLog extends InMemorySpinOperationLog {
    public override async record(record: SpinOperationRecord): Promise<void> {
        if (record.checkpoint === "committed" || record.checkpoint === "compensated") {
            await this.delete(record.sessionId, record.requestId);
            return;
        }
        await super.record(record);
    }
}

function withoutRetainedAudit(result: SpinCommandResult): SpinCommandResult {
    if (result.status !== "played" || result.audit === undefined) return result;
    // `previousState` is still required by core's retry-envelope validation; only the optional replay
    // audit can be dropped without changing what a retried requestId returns.
    const {audit: _audit, ...retained} = result;
    return retained;
}
