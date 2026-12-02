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
});
