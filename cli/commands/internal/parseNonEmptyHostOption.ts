// An explicitly empty --host/--client-host/--api-host value is not "no host": Node's listen() treats
// an empty host as "all interfaces", which would silently expose a local/dev server beyond loopback.
// Reject it (and surrounding whitespace) at argument-parse time so the documented loopback-only default
// cannot turn into a public listener through a typo such as "--host=".
export function parseNonEmptyHostOption(flag: string, usage: string): (value: string) => string {
    return (value) => {
        const host = value.trim();
        if (host.length === 0) {
            throw new Error(`${flag} requires a non-empty host. ${usage}`);
        }
        if (/\s/.test(host)) {
            throw new Error(`${flag} must not contain whitespace. ${usage}`);
        }
        return host;
    };
}
