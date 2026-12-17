import { DatabaseSync } from "node:sqlite"
import { describe, expect, it } from "@effect/vitest"
import { DateTime, Schema } from "effect"
import { createCourse, Principal, startSession, type StoreContract } from "@tutor/core"
import { ladderNext } from "@tutor/scheduler"
import { LearnerEngine } from "../src/engine.ts"
import { attach, broadcast, CLOSE_UNKNOWN_COURSE, hasCourse, LIVE_PRINCIPAL_HEADER, type LiveSocketLike, readLiveRequest, sendView } from "../src/live.ts"
import { nodeSql } from "./nodeSql.ts"

const agent = Schema.decodeUnknownSync(Principal)({
  learnerId: "lrn_1", tokenId: "tok_cc", client: "personal", agent: "claude_code", scopes: ["tutor:write"], timeZone: "UTC"
})
const web = { learnerId: "lrn_1", tokenId: "web:lrn_1", client: "web", agent: "web", scopes: ["tutor:read", "tutor:write"], timeZone: "UTC" }
const now = DateTime.makeUnsafe("2026-12-17T12:00:00Z") as DateTime.Utc
let n = 0
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`
const call = <C extends StoreContract>(e: LearnerEngine, c: C, input: unknown) =>
  e.handle(agent, c, Schema.decodeUnknownSync(c.input as any)(input) as any, now)

const fakeSocket = () => {
  let attachment: unknown = null
  const sent: Array<any> = []
  const closed: Array<number> = []
  const socket: LiveSocketLike = {
    send: (d) => void sent.push(JSON.parse(d)),
    close: (code) => void closed.push(code ?? 1000),
    serializeAttachment: (v) => void (attachment = structuredClone(v)),
    deserializeAttachment: () => attachment
  }
  return { socket, sent, closed }
}

const headers = (h: Record<string, string>) => new Headers(h)

describe("the live socket's helpers", () => {
  it("reads a forwarded upgrade, and refuses one without the Worker's principal", () => {
    const url = "https://learner/live?course=meno"
    expect(readLiveRequest(url, headers({}))).toMatchObject({ status: 426 })
    expect(readLiveRequest("https://learner/live?course=No", headers({ upgrade: "websocket" }))).toMatchObject({ status: 404 })
    expect(readLiveRequest(url, headers({ upgrade: "websocket" }))).toMatchObject({ status: 401 })
    expect(readLiveRequest(url, headers({ upgrade: "websocket", [LIVE_PRINCIPAL_HEADER]: "{\"learnerId\":1}" }))).toMatchObject({ status: 401 })
    expect(readLiveRequest(url, headers({ upgrade: "websocket", [LIVE_PRINCIPAL_HEADER]: JSON.stringify(web) }))).toEqual({ courseId: "meno", principal: web })
  })

  it("sends each socket its view once per change, and closes one whose course is gone", () => {
    const e = new LearnerEngine(nodeSql(new DatabaseSync(":memory:")), { schedule: ladderNext, newId: () => `s${++n}` })
    expect(hasCourse(e, web, "meno", now)).toBe(false)
    call(e, createCourse, { eventId: uuid(), courseId: "meno", title: "Meno", skills: [{ id: "meno", name: "Meno", prerequisites: [] }] })
    expect(hasCourse(e, web, "meno", now)).toBe(true)

    const page = fakeSocket()
    attach(page.socket, "meno", web)
    sendView(e, page.socket, now)
    broadcast(e, [page.socket], now)
    expect(page.sent.map((m) => [m._tag, m.view.seq])).toEqual([["SessionChanged", 1]])

    call(e, startSession, { eventId: uuid(), courseId: "meno" })
    broadcast(e, [page.socket], now)
    expect(page.sent).toHaveLength(2)
    expect(page.sent[1].view.session.agent).toBe("Claude Code")

    const stale = fakeSocket()
    attach(stale.socket, "gone", web)
    broadcast(e, [stale.socket, page.socket], now)
    expect(stale.closed).toEqual([CLOSE_UNKNOWN_COURSE])
    expect(page.sent).toHaveLength(2)
  })
})
