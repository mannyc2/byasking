import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Metric } from "effect"
import { CallWatch, capabilityCalls, covers, type Scope } from "../src/index.ts"
import { Caller, Notes, readNote } from "./fixtures.ts"

const read = (id: string) =>
  readNote.use((run) => run({ id })).pipe(Effect.provideService(Caller, { name: "ann" }), Effect.exit)
const counted = (outcome: string) =>
  Metric.value(Metric.withAttributes(capabilityCalls, { capability: "read_note", outcome }))

describe("every capability call", () => {
  it.effect("is counted by how it ended", () =>
    Effect.gen(function* () {
      yield* Effect.forEach(["n1", "n2", "gone", "bug"], read)
      expect(yield* counted("success")).toMatchObject({ count: 2 })
      expect(yield* counted("Missing")).toMatchObject({ count: 1 })
      expect(yield* counted("defect")).toMatchObject({ count: 1 })
    }).pipe(Effect.provide(Notes), Effect.provideService(Metric.MetricRegistry, new Map()))
  )

  it.effect("runs inside its own span and through CallWatch, which never sees the input", () =>
    Effect.gen(function* () {
      const seen: Array<unknown> = []
      yield* read("n1").pipe(
        Effect.provideService(CallWatch, {
          around: (contract, run) =>
            Effect.currentSpan.pipe(
              Effect.orDie,
              Effect.tap((span) =>
                Effect.sync(() => seen.push([contract.contractName, span.name, [...span.attributes]]))
              ),
              Effect.andThen(run)
            )
        })
      )
      expect(seen).toEqual([["read_note", "capability.read_note", [["tutor.scope", "tutor:read"]]]])
    }).pipe(Effect.provide(Layer.fresh(Notes)))
  )
})

describe("covers", () => {
  it.each<[ReadonlyArray<Scope>, Scope, boolean]>([
    [["tutor:read"], "tutor:read", true],
    [["tutor:read"], "tutor:write", false],
    [["tutor:write"], "tutor:read", true],
    [["tutor:write"], "tutor:manage", false],
    [["tutor:manage"], "tutor:read", true],
    [[], "tutor:read", false]
  ])("%j covers %s: %s", (granted, needed, expected) => expect(covers(granted, needed)).toBe(expected))
})
