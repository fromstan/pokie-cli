import fs from "fs";
import path from "path";

const CORE_ROOT = path.dirname(require.resolve("@fromstan/pokie-core/package.json"));
const WORKSPACE_NODE_MODULES = path.resolve(__dirname, "../../../node_modules");

/**
 * Copies the published @fromstan/pokie-core package into a private runtime root. The package is
 * installed from the registry and already contains its compiled dist; tests never compile a sibling
 * core checkout. The private copy keeps each consumer isolated while the dependency graph is shared
 * through the workspace's node_modules.
 */
export function stageCompiledTestRuntime(parent: string, options: {runtimeFilesOnly?: boolean} = {}): string {
    const runtimePackageRoot = path.join(parent, "node_modules/@fromstan/pokie-core");
    fs.mkdirSync(path.join(runtimePackageRoot, "dist"), {recursive: true});
    fs.copyFileSync(path.join(CORE_ROOT, "package.json"), path.join(runtimePackageRoot, "package.json"));
    fs.cpSync(path.join(CORE_ROOT, "dist", "esm"), path.join(runtimePackageRoot, "dist", "esm"), {
        recursive: true,
        filter: file => !options.runtimeFilesOnly || (!file.endsWith(".d.ts") && !file.endsWith(".map")),
    });
    fs.symlinkSync(WORKSPACE_NODE_MODULES, path.join(runtimePackageRoot, "node_modules"), "junction");
    return runtimePackageRoot;
}
