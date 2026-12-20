import { DatabaseSync, type SQLInputValue } from "node:sqlite"
import { Effect, Layer } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import type { SqlValue, SyncSql } from "@tutor/api/doSql"

const asInput = (value: unknown): SQLInputValue =>
  typeof value === "boolean"
    ? Number(value)
    : value === undefined
      ? null
      : typeof value === "string" ||
          typeof value === "number" ||
          typeof value === "bigint" ||
          value === null ||
          value instanceof Uint8Array
        ? value
        : JSON.stringify(value)

/**
 * A D1 binding over node:sqlite: the calls `@effect/sql-d1`, the directory's D1 sessions and Better Auth's tables
 * make. A session's bookmark counts the queries run, so a later one always compares greater.
 */
export const fakeD1 = (db: DatabaseSync = new DatabaseSync(":memory:")): D1Database => {
  const counter = { queries: 0 }
  const statement = (sql: string, params: ReadonlyArray<unknown> = []) => {
    const args = params.map(asInput)
    const rows = (asArrays: boolean) => {
      counter.queries++
      const prepared = db.prepare(sql)
      if (prepared.columns().length === 0) {
        return { rows: [], changes: Number(prepared.run(...args).changes) }
      }
      prepared.setReturnArrays(asArrays)
      return { rows: prepared.all(...args), changes: 0 }
    }
    const result = () => {
      const { changes, rows: results } = rows(false)
      return { results, success: true, meta: { changes } }
    }
    return {
      bind: (...next: ReadonlyArray<unknown>) => statement(sql, next),
      all: () => Promise.resolve(result()),
      run: () => Promise.resolve(result()),
      raw: () => Promise.resolve(rows(true).rows),
      first: () => Promise.resolve(rows(false).rows[0] ?? null)
    }
  }
  const database = {
    prepare: (sql: string) => statement(sql),
    batch: (statements: ReadonlyArray<ReturnType<typeof statement>>) => Promise.all(statements.map((s) => s.all())),
    exec: (sql: string) => {
      db.exec(sql)
      return Promise.resolve({ count: 0, duration: 0 })
    },
    dump: () => Promise.resolve(new ArrayBuffer(0)),
    withSession: () => {
      const before = counter.queries
      return {
        prepare: database.prepare,
        batch: database.batch,
        getBookmark: () =>
          counter.queries === before
            ? null
            : `${counter.queries.toString(16).padStart(8, "0")}-00000000-00004f5e-0badc0de`
      }
    }
  }
  // SAFETY: the subset of D1Database the Worker's code calls, with D1's own answers; anything else is never called.
  return database as unknown as D1Database
}

/** node:sqlite behind the synchronous port a Durable Object's storage gives. */
export const nodeSql = (db: DatabaseSync = new DatabaseSync(":memory:")): SyncSql => {
  const depth = { savepoints: 0 }
  const rowsOf = (query: string, params: ReadonlyArray<SqlValue>): ReadonlyArray<Readonly<Record<string, SqlValue>>> =>
    db
      .prepare(query)
      .all(...params.map(asInput))
      .map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, asSqlValue(value)])))
  return {
    all: (query, ...params) => rowsOf(query, params),
    run: (query, ...params) => void db.prepare(query).run(...params.map(asInput)),
    script: (query) => db.exec(query),
    transaction: (f) => {
      const name = `sp${depth.savepoints++}`
      db.exec(`SAVEPOINT ${name}`)
      try {
        const result = f()
        db.exec(`RELEASE ${name}`)
        return result
      } catch (error) {
        db.exec(`ROLLBACK TO ${name}`)
        db.exec(`RELEASE ${name}`)
        throw error
      }
    }
  }
}

const asSqlValue = (value: unknown): SqlValue =>
  typeof value === "string" || typeof value === "number" || value === null
    ? value
    : typeof value === "bigint"
      ? Number(value)
      : JSON.stringify(value)

/** One content block of a scripted model reply. */
export type ModelBlock =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "tool_use"; readonly id: string; readonly name: string; readonly input: unknown }

/** One call that reached the model: the key it carried and what it sent. */
export interface ModelCall {
  readonly key: string | null
  readonly body: string
}

const SSE_HEADERS = { "content-type": "text/event-stream" }

/** One server-sent event of the Messages API, by its type. */
type SseEvent = { readonly type: string } & Record<string, unknown>

/** A content block's three events: it starts, its one delta, it stops. */
const blockEvents = (block: ModelBlock, index: number): ReadonlyArray<SseEvent> =>
  block.type === "text"
    ? [
        { type: "content_block_start", index, content_block: { type: "text", text: "" } },
        { type: "content_block_delta", index, delta: { type: "text_delta", text: block.text } },
        { type: "content_block_stop", index }
      ]
    : [
        {
          type: "content_block_start",
          index,
          content_block: { type: "tool_use", id: block.id, name: block.name, input: {} }
        },
        {
          type: "content_block_delta",
          index,
          delta: { type: "input_json_delta", partial_json: JSON.stringify(block.input) }
        },
        { type: "content_block_stop", index }
      ]

/** The tokens a model call reports it used. */
export interface ModelUsage {
  readonly input: number
  readonly output: number
}

/** A reply as Anthropic's Messages API streams it. */
const streamed = (blocks: ReadonlyArray<ModelBlock>, usage: ModelUsage) => {
  const events: ReadonlyArray<SseEvent> = [
    {
      type: "message_start",
      message: {
        id: "msg_e2e",
        type: "message",
        role: "assistant",
        model: "claude-e2e",
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: usage.input, output_tokens: 1 }
      }
    },
    ...blocks.flatMap(blockEvents),
    {
      type: "message_delta",
      delta: { stop_reason: blocks.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn", stop_sequence: null },
      usage: { output_tokens: usage.output }
    },
    { type: "message_stop" }
  ]
  return new Response(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""), {
    headers: SSE_HEADERS
  })
}

/** A page Stripe hands back for the learner to go to, checkout or portal. */
export const STRIPE_PAGE = "https://checkout.stripe.com/c/pay/cs_e2e"

/**
 * The world outside, over HTTP: Anthropic's Messages API, answering each call with what `script` says, reporting the
 * tokens `usage` says, keeping the key it was called with and refusing any revoked one; Stripe, which opens a page for
 * every session asked for; and Turnstile, which passes everyone.
 */
export const outsideWorld = (
  script: (call: ModelCall, n: number) => ReadonlyArray<ModelBlock>,
  usage: (call: ModelCall, n: number) => ModelUsage = () => ({ input: 10, output: 5 })
) => {
  const calls: Array<ModelCall> = []
  /** What was asked of Stripe: the path and the form it was sent. */
  const stripe: Array<{ readonly path: string; readonly form: URLSearchParams }> = []
  const layer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.sync(() => {
        const body = request.body._tag === "Uint8Array" ? new TextDecoder().decode(request.body.body) : ""
        const headers = new Headers(request.headers)
        const answer =
          url.hostname === "api.anthropic.com"
            ? model(headers, body)
            : url.hostname === "api.stripe.com"
              ? (stripe.push({ path: url.pathname, form: new URLSearchParams(body) }),
                Response.json({ id: "cs_e2e", url: STRIPE_PAGE }))
              : Response.json({ success: true })
        return HttpClientResponse.fromWeb(request, answer)
      })
    )
  )
  const model = (headers: Headers, body: string) => {
    const call = { key: headers.get("x-api-key"), body }
    calls.push(call)
    // Anthropic refuses a key that has been revoked before it reads a word.
    if (call.key?.includes("revoked") === true) {
      return Response.json(
        { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } },
        { status: 401 }
      )
    }
    return streamed(script(call, calls.length), usage(call, calls.length))
  }
  return { layer, calls, stripe }
}
