// A locally bound dev API has no authentication. Treat only the standard loopback spellings as local;
// everything else (0.0.0.0, ::, a LAN address or a hostname resolving to one) can be reached by another
// machine and should be called out explicitly.
export function isLoopbackHost(host: string | undefined): boolean {
    if (host === undefined) return true;
    const normalized = host.trim().toLowerCase().replace(/^\[|\]$/g, "");
    return normalized === "localhost" || normalized === "::1" || normalized.startsWith("127.");
}
