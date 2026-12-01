import {MAX_PORT_NUMBER, parsePortNumber} from "../../../cli/commands/internal/parsePortNumber.js";

describe("parsePortNumber", () => {
    it("accepts the full TCP port range, including 0 for an available port", () => {
        expect(parsePortNumber("0", "--port", "Usage: test")).toBe(0);
        expect(parsePortNumber("3000", "--port", "Usage: test")).toBe(3000);
        expect(parsePortNumber(String(MAX_PORT_NUMBER), "--port", "Usage: test")).toBe(MAX_PORT_NUMBER);
    });

    it.each(["", "  ", "-1", "+1", "1.5", "1e3", "0x10", "65536", "99999999999999999999", "abc"])(
        "rejects %p before a listener is created",
        (value) => {
            expect(() => parsePortNumber(value, "--port", "Usage: test")).toThrow(
                `--port must be an integer between 0 and ${MAX_PORT_NUMBER}. Usage: test`,
            );
        },
    );
});
