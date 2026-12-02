import fs from "fs";
import path from "path";

describe("browser client assets", () => {
    const root = path.resolve(__dirname, "../../..");

    it("maps the core player bare import to a served vendor module", () => {
        const html = fs.readFileSync(path.join(root, "cli/client/index.html"), "utf-8");
        expect(html).toContain('"@fromstan/pokie-core/client/player": "./vendor/pokie-core/client/player/index.js"');
        expect(html.indexOf('type="importmap"')).toBeLessThan(html.indexOf('src="./main.js"'));
    });

    it("copies the browser-safe core player modules into the built client", () => {
        const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf-8")) as {scripts: Record<string, string>};
        const buildClient = packageJson.scripts["build-client"];
        expect(buildClient).toContain("node_modules/@fromstan/pokie-core/dist/esm/client/player");
        expect(buildClient).toContain("dist/cli/client/vendor/pokie-core/client/");
    });
});
