// Core renderers emit trusted Markdown, but authored report fields (game name, warnings, seeds and
// other user-provided strings) can contain raw HTML. Escape `<`/`>` in normal Markdown text while
// preserving fenced code blocks and inline code spans, where raw HTML is not parsed and command
// placeholders such as `<packageRoot>` should remain literal.
export function escapeMarkdownRawHtml(markdown: string): string {
    const escape = (text: string): string => text.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const lines = markdown.split("\n");
    let fence: string | undefined;
    return lines.map((line) => {
        const trimmed = line.trimStart();
        const fenceMatch = /^(```+|~~~+)/.exec(trimmed);
        if (fence === undefined && fenceMatch !== null) {
            fence = fenceMatch[1][0].repeat(3);
            return line;
        }
        if (fence !== undefined) {
            if (fenceMatch !== null && fenceMatch[1].startsWith(fence)) fence = undefined;
            return line;
        }
        // A leading ">" is Markdown blockquote syntax, not raw HTML. Keep the marker (and any
        // whitespace around it) so rendered reports such as the "At a glance" summary stay a quote.
        const blockquote = /^(\s*(?:>\s*)+)/.exec(line);
        const prefix = blockquote?.[1] ?? "";
        let output = "";
        let index = prefix.length;
        while (index < line.length) {
            const tick = line.indexOf("`", index);
            if (tick === -1) {
                output += escape(line.slice(index));
                break;
            }
            output += escape(line.slice(index, tick));
            let runEnd = tick;
            while (runEnd < line.length && line[runEnd] === "`") runEnd += 1;
            const delimiter = line.slice(tick, runEnd);
            const closing = line.indexOf(delimiter, runEnd);
            if (closing === -1) {
                output += escape(delimiter);
                index = runEnd;
                continue;
            }
            output += line.slice(tick, closing + delimiter.length);
            index = closing + delimiter.length;
        }
        return prefix + output;
    }).join("\n");
}
