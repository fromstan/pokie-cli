import {escapeMarkdownRawHtml} from "../../../cli/commands/internal/escapeMarkdownRawHtml.js";

describe("escapeMarkdownRawHtml", () => {
    it("escapes raw HTML outside code while preserving inline code and fences", () => {
        const source = [
            "# <img src=x onerror=alert(1)>",
            "Run `pokie sim <packageRoot>`.",
            "```text",
            "<script>alert(1)</script>",
            "```",
        ].join("\n");

        expect(escapeMarkdownRawHtml(source)).toBe([
            "# &lt;img src=x onerror=alert(1)&gt;",
            "Run `pokie sim <packageRoot>`.",
            "```text",
            "<script>alert(1)</script>",
            "```",
        ].join("\n"));
    });

    it("does not double-escape existing HTML entities", () => {
        expect(escapeMarkdownRawHtml("already &lt;safe&gt;")).toBe("already &lt;safe&gt;");
    });

    it("keeps blockquote markers while still escaping raw HTML inside the quote", () => {
        expect(escapeMarkdownRawHtml([
            "> **At a glance:** <b>95.76%</b>",
            "> > nested <img src=x>",
            "  > indented `pokie sim <path>` <script>alert(1)</script>",
        ].join("\n"))).toBe([
            "> **At a glance:** &lt;b&gt;95.76%&lt;/b&gt;",
            "> > nested &lt;img src=x&gt;",
            "  > indented `pokie sim <path>` &lt;script&gt;alert(1)&lt;/script&gt;",
        ].join("\n"));
    });
});
