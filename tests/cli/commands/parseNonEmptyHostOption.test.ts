import {parseNonEmptyHostOption} from "../../../cli/commands/internal/parseNonEmptyHostOption.js";

describe("parseNonEmptyHostOption", () => {
    it("trims a usable host and keeps IPv4/IPv6/hostname forms", () => {
        const parse = parseNonEmptyHostOption("--host", "Usage: test");
        expect(parse("127.0.0.1")).toBe("127.0.0.1");
        expect(parse("::1")).toBe("::1");
        expect(parse(" localhost ")).toBe("localhost");
    });

    it.each(["", "   "])("rejects an empty host value %p", (value) => {
        const parse = parseNonEmptyHostOption("--host", "Usage: test");
        expect(() => parse(value)).toThrow("--host requires a non-empty host. Usage: test");
    });

    it.each(["host name", "127.0.0.1 0"])("rejects internal whitespace in %p", (value) => {
        const parse = parseNonEmptyHostOption("--host", "Usage: test");
        expect(() => parse(value)).toThrow("--host must not contain whitespace. Usage: test");
    });
});
