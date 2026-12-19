import { type ChildProcess, spawn } from "node:child_process"
import { mkdtempSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { bundle } from "./build.ts"

/** The workerd binary that Alchemy's local runtime uses, found through the packages this app already has. */
const workerdBinary = (): string => {
  let require = createRequire(import.meta.url)
  require = createRequire(require.resolve("@alchemy.run/cloudflare/package.json"))
  require = createRequire(require.resolve("@alchemy.run/cloudflare-runtime/package.json"))
  require = createRequire(require.resolve("workerd/package.json"))
  return (require("workerd") as { default: string }).default
}

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const server = createServer()
    server.once("error", reject)
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number }
      server.close(() => resolve(port))
    })
  })

const config = (port: number, dataDir: string) => `using Workerd = import "/workerd/workerd.capnp";

const config :Workerd.Config = (
  services = [
    (name = "main", worker = .worker),
    (name = "objects", disk = (path = ${JSON.stringify(dataDir)}, writable = true)),
  ],
  sockets = [ (name = "http", address = "127.0.0.1:${port}", http = (), service = "main") ],
);

const worker :Workerd.Worker = (
  modules = [ (name = "entry.js", esModule = embed "entry.js") ],
  compatibilityDate = "2026-11-17",
  durableObjectNamespaces = [ (className = "Learner", uniqueKey = "tutor-learner", enableSql = true) ],
  durableObjectStorage = (localDisk = "objects"),
  bindings = [ (name = "LEARNER", durableObjectNamespace = "Learner") ],
);
`

export interface Running {
  readonly http: string
  readonly ws: string
  readonly stop: () => Promise<void>
  /** What workerd has printed, which is where an uncaught error in the Worker goes. */
  readonly log: () => string
}

/** Builds the test Worker and serves it in workerd on a free port, with the objects' SQLite in a new folder. */
export const startWorkerd = async (): Promise<Running> => {
  const dir = mkdtempSync(join(tmpdir(), "tutor-live-"))
  await bundle(dir)
  // After the bundle, which empties its folder.
  const dataDir = mkdtempSync(join(dir, "objects-"))
  const port = await freePort()
  writeFileSync(join(dir, "config.capnp"), config(port, dataDir))
  const child: ChildProcess = spawn(workerdBinary(), ["serve", join(dir, "config.capnp")], {
    stdio: ["ignore", "pipe", "pipe"]
  })
  let log = ""
  child.stdout!.on("data", (d) => (log += d))
  child.stderr!.on("data", (d) => (log += d))
  const http = `http://127.0.0.1:${port}`
  for (let i = 0; ; i++) {
    if (child.exitCode !== null) throw new Error(`workerd exited: ${log}`)
    const up = await fetch(`${http}/api/live`).then(
      () => true,
      () => false
    )
    if (up) break
    if (i > 100) throw new Error(`workerd didn't start: ${log}`)
    await new Promise((r) => setTimeout(r, 100))
  }
  return {
    http,
    ws: `ws://127.0.0.1:${port}`,
    log: () => log,
    stop: () =>
      new Promise((resolve) => {
        if (child.exitCode !== null) return resolve()
        child.once("exit", () => resolve())
        child.kill()
      })
  }
}
