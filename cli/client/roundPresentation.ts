import type {SessionResponse} from "./types.js";

/** The screen-scoped win and the whole paid-round win are different numbers once a feature round
 * spans more than one delivered step. Keep that split explicit: the standalone player labels the
 * current screen's win and shows the paid-round total separately. */
export type VideoSlotWinPresentation = {
    totalWin?: number;
    totalWinLabel?: string;
    roundWin?: number;
    payoutMultiplier?: number;
    payoutMultiplierLabel?: string;
};

const SCREEN_WIN_LABEL = "Win on this screen";
const SCREEN_MULTIPLIER_LABEL = "Screen win multiplier (× bet)";

export function deriveVideoSlotWinPresentation(response: SessionResponse, selectedBet: number | undefined, currentStake?: number): VideoSlotWinPresentation {
    const logicalRound = response.logicalRound;
    const currentStep = logicalRound?.currentStep;
    // A cascade can deliver several stages inside one accepted subround, and its final delivered
    // step may be the terminal losing evaluation. Both that stage list and a multi-subround feature
    // make the screen win different from the whole paid-round win.
    const stageCount = Array.isArray(response.stages) ? response.stages.length : 0;
    const stepScoped = (logicalRound?.subrounds.length ?? 0) > 1 || stageCount > 1;
    const totalWin = currentStep
        ? currentStep.totalWin
        : typeof response.totalWin === "number"
            ? response.totalWin
            : undefined;
    const bet = currentStake ?? logicalRound?.entry.bet ?? (typeof response.bet === "number" ? response.bet : selectedBet);
    const rawMultiplier = totalWin !== undefined && bet !== undefined && bet !== 0 ? totalWin / bet : undefined;
    // A positive screen win next to a literal zero multiplier reads as a contradiction. Leave the
    // row unavailable instead of inventing a ratio (matching the Studio player's own rule).
    const payoutMultiplier = rawMultiplier !== undefined && Number.isFinite(rawMultiplier) &&
        !(totalWin !== undefined && totalWin > 0 && rawMultiplier === 0)
        ? rawMultiplier
        : undefined;
    return {
        totalWin,
        ...(stepScoped
            ? {
                totalWinLabel: SCREEN_WIN_LABEL,
                roundWin: logicalRound!.totalWin,
                payoutMultiplierLabel: SCREEN_MULTIPLIER_LABEL,
            }
            : {}),
        payoutMultiplier,
    };
}
