import path from "path";
import {preparedStakeDestinationMatches} from "../../server/build/preparedStakeDestinationMatches.js";

describe("prepared Stake destination matching", () => {
    it("accepts the Preview destination as both an absolute and the same relative spelling", () => {
        const absolute = path.resolve("stake-out");
        expect(preparedStakeDestinationMatches(absolute, absolute)).toBe(true);
        expect(preparedStakeDestinationMatches("stake-out", absolute)).toBe(true);
        expect(preparedStakeDestinationMatches(undefined, absolute)).toBe(true);
    });

    it("still rejects a different destination", () => {
        expect(preparedStakeDestinationMatches("other-out", path.resolve("stake-out"))).toBe(false);
        expect(preparedStakeDestinationMatches("/tmp/other", path.resolve("stake-out"))).toBe(false);
    });
});
