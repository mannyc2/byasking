import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Schema } from "effect"
import { decodeFrameHash, encodeFrameHash, FrameConfig } from "../src/core/protocol.ts"

/** Exhibits name their states and variants in plain words, as ids. */
const Id = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9-]{0,20}$/))
const Config = Schema.Struct({ ...FrameConfig.fields, exhibit: Id, state: Id, variants: Schema.Record(Id, Id) })

describe("a frame's address", () => {
  it.prop("says everything about what it shows", [Arbitrary.schema(Config)], ([config]) => {
    expect(decodeFrameHash(encodeFrameHash(config), "")).toEqual(config)
  })

  it("falls back to a plain view for anything it can't read", () => {
    expect(decodeFrameHash("#exhibit=pressable&surface=fridge&theme=beige", "")).toMatchObject({
      exhibit: "pressable",
      surface: "web-desktop",
      theme: "light",
      cvd: "none",
      matrix: false,
      variants: {}
    })
  })
})
