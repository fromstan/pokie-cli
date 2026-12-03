// A caller-chosen bet exists only when the session advertises `availableBets` choices. A
// pre-generated outcome-source session advertises none: each artifact carries its own canonical
// stake, and its spin endpoint rejects a caller-supplied `bet`. Later artifact responses (and a
// restored session) do echo that canonical `bet` back, so treating any response bet as a new choice
// would make the next spin fail with "bet is not supported". Legacy package sessions likewise have
// no bet selector; omitting the field lets the server keep its own current bet.
export function offersBetSelection(session: Record<string, unknown>): boolean {
    return Array.isArray(session.availableBets) &&
        session.availableBets.some((bet) => typeof bet === "number" && Number.isFinite(bet));
}

export function betAfterRound(
    sessionOffersBetSelection: boolean,
    selectedBet: number | undefined,
    responseBet: unknown,
): number | undefined {
    return sessionOffersBetSelection && typeof responseBet === "number" && Number.isFinite(responseBet)
        ? responseBet
        : selectedBet;
}
