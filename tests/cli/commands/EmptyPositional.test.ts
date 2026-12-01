import {DevCommand} from "../../../cli/commands/DevCommand.js";
import {GenerateCommand} from "../../../cli/commands/GenerateCommand.js";
import {ParCommand} from "../../../cli/commands/ParCommand.js";
import {ReelCommand} from "../../../cli/commands/ReelCommand.js";
import {ReplayCommand} from "../../../cli/commands/ReplayCommand.js";

// Commander treats an empty-string positional as present, so a quoted empty path used to reach the
// project loader (and produce messages such as `Could not read "package.json"` against the current
// directory) instead of the command's own usage. Required positionals are still required when empty.
describe("explicitly empty required positionals", () => {
    const cases: Array<[string, () => {run(args: string[]): Promise<unknown>}, string[], RegExp]> = [
        ["dev", () => new DevCommand(), [""], /Usage: pokie dev <packageRoot>/],
        ["generate", () => new GenerateCommand("2.0.0"), [""], /Usage: pokie generate <packageRoot>/],
        ["par import", () => new ParCommand("2.0.0"), ["import", ""], /Usage: pokie par import <input\.xlsx>/],
        ["par export", () => new ParCommand("2.0.0"), ["export", ""], /Usage: pokie par export <config\.json>/],
        ["reel generate", () => new ReelCommand(), ["generate", ""], /Usage: pokie reel generate <blueprint\.json>/],
        ["replay", () => new ReplayCommand(), ["", "--round", "1"], /Usage: pokie replay <packageRoot>/],
    ];

    it.each(cases)("rejects an empty positional for %s before loading a project", async (_name, create, args, message) => {
        await expect(Promise.resolve().then(() => create().run(args))).rejects.toThrow(message);
    });
});
