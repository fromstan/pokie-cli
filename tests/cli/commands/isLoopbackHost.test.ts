import {isLoopbackHost} from "../../../cli/commands/internal/isLoopbackHost.js";

describe("isLoopbackHost", () => {
    it.each(["127.0.0.1", "127.1.2.3", "localhost", "LOCALHOST", "::1", "[::1]", " 127.0.0.1 ", undefined])(
        "treats %s as loopback",
        host => expect(isLoopbackHost(host)).toBe(true),
    );

    it.each(["0.0.0.0", "::", "192.168.1.20", "example.test", "fe80::1%eth0", "[::]"])(
        "treats %s as reachable from another machine",
        host => expect(isLoopbackHost(host)).toBe(false),
    );
});
