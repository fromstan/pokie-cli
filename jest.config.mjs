import path from "node:path";
import {createRequire} from "node:module";

const require = createRequire(import.meta.url);
const coreRoot = path.dirname(require.resolve("@fromstan/pokie-core/package.json"));
const studioRoot = path.dirname(require.resolve("@fromstan/pokie-studio/package.json"));

// The tests exercise the published packages' TypeScript sources through ts-jest. That keeps one
// module graph inside Jest while still resolving every dependency from node_modules, never from a
// sibling checkout.
const moduleNameMapper = {
    "^@fromstan/pokie-core/browser$": path.join(coreRoot, "src/browser.ts"),
    "^@fromstan/pokie-core/wasm$": path.join(coreRoot, "src/wasm/browser.ts"),
    "^@fromstan/pokie-core/client/player$": path.join(coreRoot, "src/client/player/index.ts"),
    "^@fromstan/pokie-core$": path.join(coreRoot, "src/index.ts"),
    "^@fromstan/pokie-studio$": path.join(studioRoot, "dist/server/index.js"),
    "^(\\.{1,2}/.+)\\.js$": "$1",
};

export default {
    testTimeout: 60000,
    testEnvironment: "node",
    moduleFileExtensions: ["ts", "tsx", "js"],
    transform: {
        "^.+\\.tsx?$": ["ts-jest", {tsconfig: "tsconfig.test.json"}],
    },
    transformIgnorePatterns: ["/node_modules/(?!@fromstan/pokie-core|@fromstan/pokie-studio)"],
    moduleNameMapper,
    testMatch: ["<rootDir>/tests/cli/**/*.test.ts"],
};
