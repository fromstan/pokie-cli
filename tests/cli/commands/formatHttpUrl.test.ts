import {formatHttpHost, formatHttpUrl} from "../../../cli/commands/internal/formatHttpUrl.js";

describe("formatHttpUrl", () => {
    it("formats IPv4, hostnames, and already-bracketed IPv6 literals unchanged", () => {
        expect(formatHttpUrl("127.0.0.1", 3000)).toBe("http://127.0.0.1:3000");
        expect(formatHttpUrl("localhost", 3100)).toBe("http://localhost:3100");
        expect(formatHttpUrl("[::1]", 3200)).toBe("http://[::1]:3200");
    });

    it("brackets a bare IPv6 literal so the URL is valid", () => {
        expect(formatHttpUrl("::1", 3000)).toBe("http://[::1]:3000");
        expect(formatHttpUrl("2001:db8::1", 8080)).toBe("http://[2001:db8::1]:8080");
        expect(formatHttpHost("::1")).toBe("[::1]");
        expect(formatHttpHost("[::1]")).toBe("[::1]");
    });
});
