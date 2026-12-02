// URL authority formatting for listener addresses. An IPv6 literal must be bracketed in a URL
// ("http://[::1]:3000"); the raw "http://::1:3000" printed by string interpolation is not a usable
// URL, and the same string is used for health checks and browser opens.
export function formatHttpHost(host: string): string {
    return host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
}

export function formatHttpUrl(host: string, port: number): string {
    return `http://${formatHttpHost(host)}:${port}`;
}
