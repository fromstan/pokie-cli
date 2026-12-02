import {describeOutputDestinationError} from "../../cli/internal/describeOutputDestinationError.js";

describe("describeOutputDestinationError", () => {
    it("names the requested destination for a missing or unusable output parent", () => {
        const error = Object.assign(new Error("ENOENT: no such file or directory"), {code: "ENOENT"});

        expect(describeOutputDestinationError("/proc/report.json", error)).toBe(
            'Could not create "/proc/report.json" because its parent folder is missing or cannot hold a temporary file. ' +
                "Create the parent folder or choose an existing writable folder.",
        );
    });

    it("uses a workbook error's nested filesystem code instead of its library code", () => {
        const error = Object.assign(new Error('Cannot write "/tmp/.book.xlsx.tmp" (EACCES).'), {
            code: "XLV_E_FILE_WRITE",
            details: {code: "EACCES"},
        });

        expect(describeOutputDestinationError("/tmp/book.xlsx", error)).toBe(
            'POKIE doesn\'t have permission to use "/tmp/book.xlsx". Choose a different location or fix its permissions.',
        );
    });

    it("keeps the shared filesystem wording for codes the core formatter knows", () => {
        const error = Object.assign(new Error("ENOTDIR: not a directory"), {code: "ENOTDIR"});

        expect(describeOutputDestinationError("/tmp/parent.txt/out.json", error)).toBe(
            '"/tmp/parent.txt/out.json" is inside a file, not a folder. Choose a different file name or folder.',
        );
    });

    it("leaves unrelated failures unchanged", () => {
        expect(describeOutputDestinationError("/tmp/out.json", new Error("render failed"))).toBeUndefined();
    });
});
