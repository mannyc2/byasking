import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Result, Schema } from "effect"
import { HostedBeat } from "../src/beat.ts"
import { beatProblems } from "../src/beatRules.ts"
import { BeatWriter } from "../src/beatWriter.ts"
import { BeatRejected } from "../src/errors.ts"
import { json, type Reply, scripted } from "./support/scripted.ts"
import type { Response } from "effect/ai"

const tutor = (id: string, text: string, extra: object = {}) => ({
  id,
  text,
  madeBy: "tutor" as const,
  why: "It is a step.",
  ...extra
})

/** Meno's paradox as an argument map: two premises, two link hues, a cue that marks the conclusion. */
const argument = {
  id: "b1",
  says: [
    { text: "If you know it", signal: { link: "link1" } },
    "you needn't look, and",
    { text: "if you don't", signal: { link: "link2" } },
    "you can't."
  ],
  scene: {
    _tag: "ArgumentMap",
    label: "Meno's paradox",
    layout: "converging",
    premises: [
      tutor("p1", "Either you know what you seek or you don't.", { signal: { link: "link1" } }),
      tutor("p2", "If you don't, you can't recognise it.", { signal: { link: "link2" } })
    ],
    conclusion: tutor("c", "So inquiry is impossible."),
    edges: [
      { from: "p1", to: "c" },
      { from: "p2", to: "c" }
    ]
  },
  cues: [{ _tag: "Mark", word: 6, part: "c", signal: { state: "attention" } }],
  ask: { _tag: "Words", says: ["Which premise would you push on?"] }
} as const

const decode = Schema.decodeUnknownResult(HostedBeat)
const problemsOf = (input: unknown) =>
  Result.match(decode(input), { onFailure: (error) => [String(error)], onSuccess: beatProblems })

const write = (reply: Reply<Response.PartEncoded>) =>
  Effect.gen(function* () {
    const model = yield* scripted({ generate: [reply] })
    return yield* BeatWriter.use((writer) =>
      writer.write({ learner: "Why can't we learn?", tutor: "Let's look at it." })
    ).pipe(Effect.provide(BeatWriter.layer.pipe(Layer.provide(model.layer))))
  })

describe("HostedBeat", () => {
  it("takes our own scenes", () => {
    const scenes = [
      argument.scene,
      {
        _tag: "Timeline",
        label: "The dialogue",
        axis: "horizontal",
        points: [
          tutor("t1", "Meno asks", { when: { words: "First" } }),
          tutor("t2", "Socrates answers", { when: { words: "Then" } })
        ]
      },
      {
        _tag: "CodeWalk",
        label: "A template",
        firstLine: 3,
        lines: [{ tokens: [{ kind: "plain", text: "<div>{name}</div>" }] }],
        note: { line: 3, part: tutor("n", "Markup in code is shown as code.") }
      },
      {
        _tag: "Diagram",
        label: "Recollection",
        nodes: [tutor("a", "Soul"), tutor("b", "Knowledge")],
        edges: [{ from: "a", to: "b" }],
        outline: [{ text: "The soul already holds knowledge", depth: 0 }],
        signals: { a: { link: "link1" }, "a>b": { link: "link2" } }
      },
      {
        _tag: "ArtifactBlocks",
        label: "Two views",
        blocks: [
          { _tag: "Prose", id: "x", says: [{ text: "this one", signal: { link: "link3" } }] },
          {
            _tag: "Graph",
            id: "g",
            label: "Links",
            nodes: [tutor("g1", "Idea", { signal: { link: "link3" } })],
            edges: []
          },
          { _tag: "Facts", id: "f", facts: [{ label: "Dialogue", value: "Meno" }] }
        ]
      }
    ]
    const { ask: _ask, ...plain } = argument
    for (const scene of scenes) expect(problemsOf({ ...plain, scene, cues: [], says: ["Look."] })).toEqual([])
    expect(problemsOf(argument)).toEqual([])
  })

  it("refuses markup, links and control characters in what is said or shown", () => {
    for (const says of [["<b>Look</b>"], ["See https://example.com"], ["![x](y.png)"], ["line\nbreak"]]) {
      expect(problemsOf({ ...argument, says })).not.toEqual([])
    }
    const html = { ...argument.scene, conclusion: tutor("c", "<script>alert(1)</script>") }
    expect(problemsOf({ ...argument, scene: html })).not.toEqual([])
  })

  it("has three link hues, no more", () => {
    expect(problemsOf({ ...argument, says: [{ text: "this", signal: { link: "link4" } }] })).not.toEqual([])
  })

  it("puts each hue on one thing, and every linked phrase on the stage", () => {
    const twice = {
      ...argument.scene,
      conclusion: tutor("c", "So inquiry is impossible.", { signal: { link: "link1" } })
    }
    expect(problemsOf({ ...argument, scene: twice })).toEqual(["link1 marks 2 things; a hue names one thing"])
    const cued = { ...argument, cues: [{ _tag: "Mark", word: 1, part: "c", signal: { link: "link2" } }] }
    expect(problemsOf(cued)).toEqual(["link2 marks 2 things; a hue names one thing"])
    const unmatched = { ...argument, says: [...argument.says, { text: "this", signal: { link: "link3" } }] }
    expect(problemsOf(unmatched)).toEqual(["the words use link3, but nothing on the stage carries it"])
  })

  it("needs ids that are unique and resolve, cues inside the words, and a reason for the tutor's parts", () => {
    const scene = argument.scene
    expect(problemsOf({ ...argument, scene: { ...scene, conclusion: tutor("p1", "Same id") } })).toContain(
      "the id p1 is used twice"
    )
    expect(problemsOf({ ...argument, scene: { ...scene, edges: [{ from: "p1", to: "nowhere" }] } })).toEqual([
      "edge p1>nowhere names nowhere, which isn't there"
    ])
    expect(problemsOf({ ...argument, cues: [{ _tag: "Show", word: 99, part: "ghost" }] })).toEqual([
      "a cue names ghost, which isn't on the stage",
      "a cue waits for word 99, but only 13 are said"
    ])
    const { why: _why, ...unexplained } = tutor("c", "So inquiry is impossible.")
    expect(problemsOf({ ...argument, scene: { ...scene, conclusion: unexplained } })).toEqual([
      "c is the tutor's but doesn't say why"
    ])
  })

  it("never claims the source's own words", () => {
    const quoted = { ...argument.scene, conclusion: { ...tutor("c", "So inquiry is impossible."), madeBy: "source" } }
    expect(problemsOf({ ...argument, scene: quoted })).not.toEqual([])
    expect(problemsOf({ ...argument, scene: { _tag: "Passage", label: "Meno", ref: "Meno 80d" } })).not.toEqual([])
  })

  it("encodes to JSON for the page", () => {
    const beat = Schema.decodeSync(HostedBeat)(argument)
    const encoded = Schema.encodeSync(Schema.fromJsonString(HostedBeat))(beat)
    expect(Schema.decodeSync(Schema.fromJsonString(HostedBeat))(encoded)).toEqual(beat)
  })
})

describe("BeatWriter", () => {
  it.effect("draws a beat that keeps the stage's rules", () =>
    Effect.gen(function* () {
      const beat = yield* write(json(argument))
      expect(beat.scene._tag).toBe("ArgumentMap")
    })
  )

  it.effect("rejects a beat that breaks them, a refusal, a cut-off reply and one that isn't a beat", () =>
    Effect.gen(function* () {
      const twice = { ...argument, cues: [{ _tag: "Mark", word: 1, part: "c", signal: { link: "link2" } }] }
      for (const reply of [
        json(twice),
        json(argument, "content-filter"),
        json(argument, "length"),
        json({ html: "<p>hi</p>" })
      ]) {
        const error = yield* Effect.flip(write(reply))
        expect(error).toBeInstanceOf(BeatRejected)
        expect(error.problems.length).toBeGreaterThan(0)
      }
    })
  )
})
