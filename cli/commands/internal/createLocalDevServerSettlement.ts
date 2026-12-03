// Kept as the command-facing name for the shared bounded in-memory retention policy used by the
// `pokie serve`/`pokie dev` listeners; see createBoundedInMemoryRetention.ts for the policy itself.
export {createBoundedInMemoryRetention as createLocalDevServerSettlement} from "../../../server/runtime/createBoundedInMemoryRetention.js";
