import { DatabaseSync } from "node:sqlite"
import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Schema } from "effect"
import { createCourse, getCourse, Principal } from "@tutor/core"
import { ladderNext } from "@tutor/scheduler"
import { storeFromStub } from "../src/client.ts"
import { LearnerEngine, lookupContract } from "../src/engine.ts"
import { decodeInput, encodeResult } from "../src/wire.ts"
import { nodeSql } from "./nodeSql.ts"

const p = Schema.decodeUnknownSync(Principal)({
  learnerId: "lrn_1", tokenId: "tok_1", client: "personal", agent: "claude_code", scopes: ["tutor:write"], timeZone: "UTC"
})

// The object's side, as Learner.do.ts runs it, behind a JSON round trip standing in for the RPC boundary.
const engine = new LearnerEngine(nodeSql(new DatabaseSync(":memory:")), { schedule: ladderNext, newId: () => "x" })
const json = <A>(a: A): A => JSON.parse(JSON.stringify(a))
const stub = {
  call: (principal: unknown, tool: string, input: unknown) =>
    Effect.gen(function*() {
      const contract = lookupContract(tool)!
      const now = yield* DateTime.now
      const decoded = Schema.decodeUnknownSync(Principal)(json(principal))
      return json(encodeResult(contract, engine.handle(decoded, contract, decodeInput(contract, json(input)), now)))
    })
}

describe("the Learner object's wire", () => {
  it.effect("carries results and typed failures through JSON", () =>
    Effect.gen(function*() {
      const store = storeFromStub(stub, p)
      const input = Schema.decodeUnknownSync(createCourse.input)({
        eventId: crypto.randomUUID(), courseId: "c", title: "C", skills: [{ id: "a", name: "A", prerequisites: [] }]
      })
      const created = yield* store.call(createCourse, input)
      expect(created.courseId).toBe("c")
      const failure = yield* Effect.flip(store.call(getCourse, Schema.decodeUnknownSync(getCourse.input)({ courseId: "z" })))
      expect(failure._tag).toBe("UnknownCourse")
      expect(failure).toBeInstanceOf(Object)
    }))
})
