import { describe, expect, it } from "@effect/vitest"
import { Clock, Effect } from "effect"
import { type KvBackend, KvTable, kvNamespace, namedEachCall, tableBackend } from "../src/oauthStore.ts"
import { nodeSql } from "../src/testing/sqlite.ts"

const setup = () => {
  let now = 1_000_000
  const run = <A>(effect: Effect.Effect<A>) =>
    Effect.runPromise(
      Effect.flatMap(Clock.Clock, (clock) =>
        // oxlint-disable-next-line typescript/no-misused-spread -- only the two readings below are asked for
        Effect.provideService(effect, Clock.Clock, { ...clock, currentTimeMillis: Effect.sync(() => now * 1000) })
      )
    )
  return { kv: kvNamespace(tableBackend(new KvTable(nodeSql())), run), advance: (s: number) => void (now += s) }
}

describe("OAuth store in a Durable Object", () => {
  it("reads its own writes at once, as text or JSON, and forgets deleted keys", async () => {
    const { kv } = setup()
    await kv.put("client:a", JSON.stringify({ clientId: "a" }))
    expect(await kv.get("client:a", { type: "json" })).toEqual({ clientId: "a" })
    expect(await kv.get("client:a")).toBe('{"clientId":"a"}')
    await kv.put("client:a", "{}")
    expect(await kv.get("client:a", "json")).toEqual({})
    await kv.delete("client:a")
    expect(await kv.get("client:a")).toBeNull()
  })

  it("expires keys by TTL and by absolute time, and drops them from lists", async () => {
    const { kv, advance } = setup()
    await kv.put("token:u:g:1", "t", { expirationTtl: 60 })
    await kv.put("grant:u:g", "g", { expiration: 1_000_120 })
    advance(61)
    expect(await kv.get("token:u:g:1")).toBeNull()
    expect(await kv.get("grant:u:g")).toBe("g")
    advance(60)
    expect((await kv.list({ prefix: "grant:" })).keys).toEqual([])
  })

  it("keeps key metadata and returns it in lists", async () => {
    const { kv } = setup()
    await kv.put("grant:u:g1", "{}", { metadata: { clientId: "c", scope: ["tutor:read"] }, expirationTtl: 3600 })
    const listed = await kv.list({ prefix: "grant:u:" })
    expect(listed.keys).toEqual([
      { name: "grant:u:g1", expiration: 1_003_600, metadata: { clientId: "c", scope: ["tutor:read"] } }
    ])
    expect((await kv.getWithMetadata("grant:u:g1", "json")).metadata).toEqual({ clientId: "c", scope: ["tutor:read"] })
  })

  it("pages through a prefix in order with a cursor, without other prefixes leaking in", async () => {
    const { kv } = setup()
    for (let i = 0; i < 25; i++) await kv.put(`grant:u:${String(i).padStart(2, "0")}`, "{}")
    await kv.put("grant:v:00", "{}")
    await kv.put("grant:u", "not under the prefix")
    const seen: Array<string> = []
    let cursor: string | undefined
    let pages = 0
    do {
      const page = await kv.list({ prefix: "grant:u:", limit: 10, cursor: cursor ?? null })
      seen.push(...page.keys.map((k) => k.name))
      cursor = page.list_complete ? undefined : page.cursor
      pages++
    } while (cursor)
    expect(pages).toBe(3)
    expect(seen).toHaveLength(25)
    expect(seen[0]).toBe("grant:u:00")
    expect(seen.at(-1)).toBe("grant:u:24")
  })

  it("finds a prefix by the key's own index, without reading the rest of the table", () => {
    const sql = nodeSql()
    const asked: Array<string> = []
    const table = new KvTable({ ...sql, all: (query, ...params) => (asked.push(query), sql.all(query, ...params)) })
    for (const cursor of [null, "grant:u:1"]) {
      asked.length = 0
      table.list({ prefix: "grant:u:", cursor }, 0)
      const [step] = sql.all(`EXPLAIN QUERY PLAN ${asked[0]}`, "grant:u:", "grant:u;", 0, 10)
      expect(step!.detail).toMatch(/^SEARCH kv USING PRIMARY KEY \(key>/)
    }
    asked.length = 0
    table.getWithMetadata("grant:u:1", 0)
    expect(asked).toHaveLength(1)
  })

  it("keeps to the prefix for a cursor from outside it", async () => {
    const { kv } = setup()
    for (const key of ["a:1", "b:1", "b:é", "c:1"]) await kv.put(key, "x")
    const names = async (cursor: string) => (await kv.list({ prefix: "b:", cursor })).keys.map((k) => k.name)
    expect(await names("a:")).toEqual(["b:1", "b:é"])
    expect(await names("b:1")).toEqual(["b:é"])
  })

  it("treats a prefix's LIKE characters literally", async () => {
    const { kv } = setup()
    await kv.put("a%b:1", "x")
    await kv.put("axb:1", "y")
    expect((await kv.list({ prefix: "a%b:" })).keys.map((k) => k.name)).toEqual(["a%b:1"])
  })
})

describe("namedEachCall", () => {
  it.effect("names the object again for every call, as Cloudflare refuses a handle kept from another request", () =>
    Effect.gen(function* () {
      const table = tableBackend(new KvTable(nodeSql()))
      let request = 0
      /** A handle that works only during the request that made it. */
      const handle = (): KvBackend => {
        const madeIn = request
        const here = <A>(effect: Effect.Effect<A>) =>
          Effect.suspend(() => (madeIn === request ? effect : Effect.die("I/O on behalf of a different request")))
        return {
          get: (key) => here(table.get(key)),
          getWithMetadata: (key) => here(table.getWithMetadata(key)),
          put: (key, value, options) => here(table.put(key, value, options)),
          delete: (key) => here(table.delete(key)),
          list: (options) => here(table.list(options))
        }
      }
      const kv = namedEachCall(handle)
      request++
      yield* kv.put("client:a", "1")
      request++
      expect(yield* kv.get("client:a")).toBe("1")
      expect((yield* kv.getWithMetadata("client:a")).value).toBe("1")
      request++
      expect((yield* kv.list()).keys).toHaveLength(1)
      yield* kv.delete("client:a")
      expect(yield* kv.get("client:a")).toBe(null)
    })
  )
})
