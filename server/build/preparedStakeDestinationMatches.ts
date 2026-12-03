import path from "path";

// A Preview resolves its destination with path.resolve(outDir ?? default). The build request may carry
// the same destination as the relative text the user typed, not the absolute spelling Preview returned;
// compare the resolved identities instead of rejecting a valid operation because of the spelling.
export function preparedStakeDestinationMatches(outDir: string | undefined, preparedDestination: string): boolean {
    return outDir === undefined || path.resolve(outDir) === preparedDestination;
}
