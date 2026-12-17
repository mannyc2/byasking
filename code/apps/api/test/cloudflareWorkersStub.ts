/** Node has no workerd runtime module; the OAuth library only needs the base classes to exist. */
export class WorkerEntrypoint {
  ctx: unknown
  env: unknown
  constructor(ctx?: unknown, env?: unknown) {
    this.ctx = ctx
    this.env = env
  }
}
export class DurableObject extends WorkerEntrypoint {}
export const env = {}
export const waitUntil = (_: Promise<unknown>) => {}
