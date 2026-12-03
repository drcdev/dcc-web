// Stands in for `cloudflare:workers` while the site's pages are prerendered in Node
// (`prerenderEnvironment: "node"`). EmDash's modules import it at the top level, and a prerendered
// page never reads a binding, so empty stand-ins are enough. Only the prerender environment uses
// this file (astro.config.mjs, contracts/configuration.md A5); the built Worker gets the real module.
export const env = {};
export class WorkerEntrypoint {}
export class DurableObject {}
export class RpcTarget {}
export class WorkflowEntrypoint {}
export function waitUntil() {}
export const exports = {};
export default {};
