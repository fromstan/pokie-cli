import {betAfterRound, offersBetSelection} from "../../../cli/client/betSelection.js";

describe("client bet selection capability", () => {
    it("recognizes a session that advertises bet choices", () => {
        expect(offersBetSelection({availableBets: [0.1, 1, 5]})).toBe(true);
        expect(offersBetSelection({bet: 1, availableBets: [1, 2]})).toBe(true);
        expect(offersBetSelection({availableBets: [0]})).toBe(true);
    });

    it("does not treat an echoed current bet as a caller choice", () => {
        expect(offersBetSelection({bet: 1})).toBe(false);
        expect(offersBetSelection({})).toBe(false);
        expect(offersBetSelection({availableBets: []})).toBe(false);
        expect(offersBetSelection({availableBets: ["1", null]})).toBe(false);
    });

    it("does not echo a canonical artifact stake back as the next selection", () => {
        expect(betAfterRound(false, undefined, 1)).toBeUndefined();
        expect(betAfterRound(false, 2, 1)).toBe(2);
    });

    it("adopts the accepted bet for a session that offers bet selection", () => {
        expect(betAfterRound(true, 1, 2)).toBe(2);
        expect(betAfterRound(true, 1, Number.NaN)).toBe(1);
        expect(betAfterRound(true, 1, undefined)).toBe(1);
    });
});
