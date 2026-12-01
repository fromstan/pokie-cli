import path from "node:path";
import {fileURLToPath} from "node:url";

const configDir = path.dirname(fileURLToPath(import.meta.url));
const coreRoot = path.resolve(configDir, "../pokie-core");
const studioRoot = path.resolve(configDir, "../pokie-studio");

const moduleNameMapper = {
    "^@fromstan/pokie-core$": path.join(coreRoot, "src/index.ts"),
    "^@fromstan/pokie-core/browser$": path.join(coreRoot, "src/browser.ts"),
    "^@fromstan/pokie-core/wasm$": path.join(coreRoot, "src/wasm/browser.ts"),
    "^@fromstan/pokie-core/client/player$": path.join(coreRoot, "src/client/player/index.ts"),
    "^@fromstan/pokie-studio$": path.join(studioRoot, "server/index.ts"),
    "^(\\.{1,2}/.+)\\.js$": "$1",
};

export default {
    testTimeout: 60000,
    testEnvironment: "node",
    moduleFileExtensions: ["ts", "tsx", "js"],
    transform: {
        "^.+\\.tsx?$": ["ts-jest", {tsconfig: "tsconfig.test.json"}],
    },
    moduleNameMapper,
    testMatch: ["<rootDir>/tests/cli/**/*.test.ts"],
};
