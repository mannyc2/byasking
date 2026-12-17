// Alchemy imports the Worker's code in Node to read its definition, and Node cannot load workerd's
// `cloudflare:*` modules (@cloudflare/workers-oauth-provider imports `cloudflare:workers` at load).
// This hook stands in for them in Node only, as apps/api/vitest.config.ts does for the tests; the
// deployed bundle keeps the real modules. `pnpm alchemy <command>` loads it (see package.json): the path
// is absolute because the web build runs in apps/web with the same NODE_OPTIONS.
import { registerHooks } from "node:module"

const stub = `data:text/javascript,${encodeURIComponent(`
export class WorkerEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env } }
export class DurableObject extends WorkerEntrypoint {}
export class WorkflowEntrypoint extends WorkerEntrypoint {}
export class RpcTarget {}
export const env = {}
export const waitUntil = () => {}
export default {}
`)}`

registerHooks({
  resolve: (specifier, context, next) =>
    specifier.startsWith("cloudflare:") ? { url: stub, shortCircuit: true } : next(specifier, context)
})
