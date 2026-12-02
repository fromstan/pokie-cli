import {isLoopbackHost} from "./isLoopbackHost.js";

export function warnIfNonLoopback(host: string | undefined, label: string): void {
    if (isLoopbackHost(host)) return;
    console.error(
        `Warning: the ${label} is bound to "${host}" and has no authentication. ` +
            "Anyone who can reach that address can use it; bind to a loopback host unless you intend to expose it.",
    );
}
