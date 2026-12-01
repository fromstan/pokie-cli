import {parseCanonicalNonNegativeInteger} from "./parseCanonicalNonNegativeInteger.js";

// The largest valid TCP/UDP port. Node itself rejects anything above this from server.listen() with a
// RangeError, but by then a command may already have spent time loading a game or publishing previews.
// Validate at argument-parse time so a typo such as "--port 70000" is reported as an invalid port
// instead of a generic "listener could not start" diagnostic.
export const MAX_PORT_NUMBER = 65535;

// Shared by every CLI option that names a TCP port (listener ports and the client's --api-port). The
// canonical-integer parser also rejects empty values, whitespace, signs, leading zeros, and
// scientific/hex spellings -- all of which plain Number(value) would silently accept.
export function parsePortNumber(value: string, flag: string, usage: string): number {
    const parsed = parseCanonicalNonNegativeInteger(value);
    if (parsed === undefined || parsed > MAX_PORT_NUMBER) {
        throw new Error(`${flag} must be an integer between 0 and ${MAX_PORT_NUMBER}. ${usage}`);
    }
    return parsed;
}
