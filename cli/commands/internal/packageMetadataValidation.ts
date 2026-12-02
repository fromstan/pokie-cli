// Shared npm-package metadata rules for commands that write or generate a package.json. Core keeps
// game ids/versions permissive (non-empty strings), but npm itself requires an npm-safe name and a
// semver version; validating here prevents a successful build/init from producing an unpublishable
// package.
const NPM_PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
export const NPM_PACKAGE_NAME_MAX_LENGTH = 214;
// The semver.org 2.0.0 grammar: MAJOR.MINOR.PATCH with optional prerelease and build identifiers.
const SEMVER =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

export function isValidNpmPackageName(value: string): boolean {
    return value.length > 0 && value.length <= NPM_PACKAGE_NAME_MAX_LENGTH && NPM_PACKAGE_NAME.test(value);
}

export function isValidSemver(value: string): boolean {
    return SEMVER.test(value);
}
