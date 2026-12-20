import * as Layers from "@effect-diagram/board/Layers"
import * as Look from "@effect-diagram/scene/Look"
import { describe, expect, it } from "@effect/vitest"
import type { Signal } from "@tutor/design-system/options"
import { dark, light } from "@tutor/design-system/tokens"
import { Effect } from "effect"
import { drawDiagramSvg } from "../src/engine.ts"
import { SIGNAL_NAMES, signalClass, signalOfClass, signalRules, tutorLook, tutorLookOverride } from "../src/look.ts"

const styleOf = (name: string) =>
  Object.assign({}, ...tutorLook.rules.filter(({ when }) => when.class === `sig-${name}`).map(({ set }) => set))

describe("tutorLook", () => {
  it("passes the engine's own audit, light and dark", () => {
    expect(Look.audit(tutorLook)).toEqual([])
    expect(Look.merge(Look.standard, tutorLookOverride)).toEqual(tutorLook)
  })

  it("takes its neutrals from the tokens, and keeps hue out of the chrome", () => {
    for (const [palette, { neutral }] of [
      [tutorLook.light, light],
      [tutorLook.dark, dark]
    ] as const) {
      expect(palette).toMatchObject({
        canvas: neutral.ground,
        surface: neutral.surface,
        text: neutral.text,
        border: neutral.lineStrong,
        accent: neutral.action
      })
    }
  })

  it("takes every signal's line and fill from the tokens", () => {
    for (const [palette, { signal }] of [
      [tutorLook.light, light],
      [tutorLook.dark, dark]
    ] as const) {
      expect(palette).toBeDefined()
      for (const name of SIGNAL_NAMES) {
        expect(palette?.sequential).toContain(signal[name].fill)
        if (name !== "own") expect(palette?.categorical).toContain(signal[name].line)
      }
    }
  })

  it("gives each signal a form besides its hue, and dashes only what is the learner's own", () => {
    expect(styleOf("agree")).toMatchObject({ effect: ["ring-gap", "ring"], weight: 600 })
    expect(styleOf("conflict")).toMatchObject({ shape: "struck", head: "cross" })
    expect(styleOf("attention")).toMatchObject({ effect: "highlighter" })
    expect(SIGNAL_NAMES.filter((name) => styleOf(name).dash !== undefined)).toEqual(["own"])
  })
})

describe("signals", () => {
  it.each<[Signal, string]>([
    [{ link: "link1" }, "sig-link1"],
    [{ link: "link2" }, "sig-link2"],
    [{ link: "link3" }, "sig-link3"],
    [{ state: "agree" }, "sig-agree"],
    [{ state: "conflict" }, "sig-conflict"],
    [{ state: "attention" }, "sig-attention"],
    [{ state: "own" }, "sig-own"],
    [{ link: "link1", state: "agree" }, "sig-link1 sig-agree"]
  ])("names %o as %s, and reads it back", (signal, classes) => {
    expect(signalClass(signal)).toBe(classes)
    expect(signalOfClass(`made-tutor ${classes}`)).toEqual({ link: undefined, state: undefined, ...signal })
  })

  it("has no class for no signal", () => {
    expect(signalClass(undefined)).toBe("")
    expect(signalOfClass("made-tutor")).toBeUndefined()
  })

  it.effect("marks a part by its key, an edge by either spelling", () =>
    Effect.gen(function* () {
      const draw = (signals: Record<string, Signal>) =>
        drawDiagramSvg(
          {
            _tag: "Model",
            type: "flowchart",
            model: { nodes: [{ id: "a" }, { id: "b" }], edges: [{ from: "a", to: "b" }] }
          },
          { look: Look.merge(tutorLook, { rules: signalRules(signals) }) }
        )
      const plain = yield* draw({})
      const beat = yield* draw({ "a>b": { state: "agree" } })
      expect(beat).not.toBe(plain)
      expect(yield* draw({ "a->b": { state: "agree" } })).toBe(beat)
    }).pipe(Effect.provide(Layers.test))
  )
})
