// Stands in for `cloudflare:workers` under Vitest (vitest.config.ts aliases the module to this file). EmDash's
// modules import it at the top level, and `cloudflare:workers` exists only in the Worker, so Node needs empty
// stand-ins. A test that needs a value mocks the module (`vi.mock("cloudflare:workers")`).
export const env = {};
export class WorkerEntrypoint {}
export class DurableObject {}
export class RpcTarget {}
export class WorkflowEntrypoint {}
export function waitUntil() {}
export const exports = {};
export default {};
