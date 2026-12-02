import {dispatch} from "../../cli/dispatch.js";
import type {CliCommandHandling} from "../../cli/CliCommandHandling.js";

function failingCommand(error: unknown): CliCommandHandling {
    return {getName: () => "build", run: () => Promise.reject(error)} as unknown as CliCommandHandling;
}

describe("dispatch error diagnostics", () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("names a destination whose parent is a file instead of printing raw ENOTDIR", async () => {
        const error = Object.assign(new Error("ENOTDIR: not a directory, lstat '/tmp/parent.json/child'"), {
            code: "ENOTDIR",
            path: "/tmp/parent.json/child",
        });
        const printed: string[] = [];
        jest.spyOn(console, "error").mockImplementation((message: unknown) => {
            printed.push(String(message));
        });

        expect(await dispatch([failingCommand(error)], ["node", "pokie", "build"])).toBe(1);
        expect(printed).toEqual(['"/tmp/parent.json/child" is inside a file, not a folder. Choose a different file name or folder.']);
    });

    it("names the requested destination when its atomic publication probe fails", async () => {
        const error = Object.assign(new Error("ENOENT: no such file or directory, mkdir '/proc/.build.atomic-preflight-0123456789abcdef01234567'"), {
            code: "ENOENT",
            path: "/proc/.build.atomic-preflight-0123456789abcdef01234567",
        });
        const printed: string[] = [];
        jest.spyOn(console, "error").mockImplementation((message: unknown) => {
            printed.push(String(message));
        });

        expect(await dispatch([failingCommand(error)], ["node", "pokie", "build"])).toBe(1);
        expect(printed).toEqual([
            'Could not create "/proc/build" because its parent folder is missing or cannot hold a temporary file. ' +
                "Create the parent folder or choose an existing writable folder.",
        ]);
    });

    it("names the requested destination for a permission failure inside its publication probe", async () => {
        const error = Object.assign(new Error("EACCES: permission denied, mkdir '/tmp/out/.stake.atomic-preflight-0123456789abcdef01234567'"), {
            code: "EACCES",
            path: "/tmp/out/.stake.atomic-preflight-0123456789abcdef01234567",
        });
        const printed: string[] = [];
        jest.spyOn(console, "error").mockImplementation((message: unknown) => {
            printed.push(String(message));
        });

        expect(await dispatch([failingCommand(error)], ["node", "pokie", "build"])).toBe(1);
        expect(printed).toEqual([
            'POKIE doesn\'t have permission to use "/tmp/out/stake". Choose a different location or fix its permissions.',
        ]);
    });

    it("names the requested directory when a package staging sibling fails", async () => {
        const error = Object.assign(new Error("ENOENT: no such file or directory, mkdir '/proc/nopkg.tmp-0123456789ab'"), {
            code: "ENOENT",
            path: "/proc/nopkg.tmp-0123456789ab",
        });
        const printed: string[] = [];
        jest.spyOn(console, "error").mockImplementation((message: unknown) => {
            printed.push(String(message));
        });

        expect(await dispatch([failingCommand(error)], ["node", "pokie", "build"])).toBe(1);
        expect(printed).toEqual([
            'Could not create "/proc/nopkg" because its parent folder is missing or cannot hold a temporary file. ' +
                "Create the parent folder or choose an existing writable folder.",
        ]);
    });

    it("names the requested file when a Blueprint staging sibling fails", async () => {
        const error = Object.assign(new Error("ENOENT: no such file or directory, open '/proc/.game.json.staging-0123456789ab'"), {
            code: "ENOENT",
            path: "/proc/.game.json.staging-0123456789ab",
        });
        const printed: string[] = [];
        jest.spyOn(console, "error").mockImplementation((message: unknown) => {
            printed.push(String(message));
        });

        expect(await dispatch([failingCommand(error)], ["node", "pokie", "build"])).toBe(1);
        expect(printed).toEqual([
            'Could not create "/proc/game.json" because its parent folder is missing or cannot hold a temporary file. ' +
                "Create the parent folder or choose an existing writable folder.",
        ]);
    });

    it("reports a missing path as a project-path problem instead of an unknown command", async () => {
        const printed: string[] = [];
        jest.spyOn(console, "error").mockImplementation((message: unknown) => {
            printed.push(String(message));
        });

        expect(await dispatch([], ["node", "pokie", "/tmp/does-not-exist"])).toBe(1);
        expect(printed).toEqual([
            '"/tmp/does-not-exist" does not exist or is not a POKIE project. Check the path, then run "pokie inspect <path>" or "pokie --help".',
        ]);
    });

    it("reports a missing project-file path even without a directory separator", async () => {
        const printed: string[] = [];
        jest.spyOn(console, "error").mockImplementation((message: unknown) => {
            printed.push(String(message));
        });

        expect(await dispatch([], ["node", "pokie", "does-not-exist.json"])).toBe(1);
        expect(printed).toEqual([
            '"does-not-exist.json" does not exist or is not a POKIE project. Check the path, then run "pokie inspect <path>" or "pokie --help".',
        ]);
    });

    it("keeps command suggestions for a bare typo", async () => {
        const printed: string[] = [];
        jest.spyOn(console, "error").mockImplementation((message: unknown) => {
            printed.push(String(message));
        });
        const build = {getName: () => "build", run: () => Promise.resolve(0)} as unknown as CliCommandHandling;

        expect(await dispatch([build], ["node", "pokie", "buil"])).toBe(1);
        expect(printed).toEqual(["Unknown command \"buil\". Did you mean `build`? Run `pokie build --help` for usage."]);
    });

    it("keeps an unrelated command failure unchanged", async () => {
        const printed: string[] = [];
        jest.spyOn(console, "error").mockImplementation((message: unknown) => {
            printed.push(String(message));
        });

        expect(await dispatch([failingCommand(new Error("This build cannot be planned."))], ["node", "pokie", "build"])).toBe(1);
        expect(printed).toEqual(["This build cannot be planned."]);
    });
});
