import * as Layers from "@effect-diagram/board/Layers"
import * as Scene from "@effect-diagram/scene/Scene"
import { expect, layer } from "@effect/vitest"
import { Effect } from "effect"
import { resolveDiagramType } from "../src/engine.ts"
import { DiagramRefused } from "../src/problem.ts"
import { simpleToFlowchart } from "../src/simple.ts"
import { compileDiagramStory, type DiagramStep, stepSceneAt } from "../src/story.ts"
import { paradox } from "./fixtures.ts"

const base = simpleToFlowchart(paradox)

const cues: ReadonlyArray<DiagramStep> = [
  { id: "agree", signals: { know: { state: "agree" }, "know>need": null } },
  { id: "answer", shows: ["mine"], signals: { need: { state: "attention" } } },
  {
    id: "third",
    patch: [
      { op: "add", path: "/nodes/-", value: { id: "third", label: "A third way" } },
      { op: "add", path: "/edges/-", value: { from: "need", to: "third" } }
    ]
  }
]

const words = (scene: Scene.Scene) => JSON.stringify(scene)

layer(Layers.test)("compileDiagramStory", (it) => {
  it.effect("draws the first picture and one for each cue, on one seekable timeline", () =>
    Effect.gen(function* () {
      const story = yield* compileDiagramStory("flowchart", base, cues)
      expect(story.ids).toEqual(["base", "agree", "answer", "third"])
      expect(story.scenes).toHaveLength(4)
      expect(story.problems).toEqual([])
      expect(story.audit).toEqual([])
      expect([...story.timeline.labels.keys()]).toEqual(expect.arrayContaining(["agree", "answer", "third"]))

      // The same time gives the same frame, whatever was asked for before it.
      const middle = story.timeline.durationMs / 2
      const frame = story.timeline.sample(middle)
      story.timeline.sample(story.timeline.durationMs)
      story.timeline.sample(0)
      expect(story.timeline.sample(middle)).toEqual(frame)
    })
  )

  it.effect("leaves a part undrawn, and the lines to it, until its cue", () =>
    Effect.gen(function* () {
      const story = yield* compileDiagramStory("flowchart", base, cues)
      const shown = story.scenes.map((scene) => words(scene).includes("recollection"))
      expect(shown).toEqual([false, false, true, true])
      expect(words(story.scenes[1]!)).not.toContain("mine->need")
      expect(words(story.scenes[2]!)).toContain("mine->need")
      expect(story.scenes[0]!.description).toContain("2 steps")
      expect(words(story.timeline.sample(0))).not.toContain("recollection")
      expect(story.scenes.map((scene) => words(scene).includes("third way"))).toEqual([false, false, false, true])
    })
  )

  it.effect("looks a step's picture up at once, and stops at either end", () =>
    Effect.gen(function* () {
      const story = yield* compileDiagramStory("flowchart", base, cues)
      expect([0, 1, 2, 3].map((step) => stepSceneAt(story, step))).toEqual(story.scenes)
      expect(stepSceneAt(story, -1)).toBe(story.scenes[0])
      expect(stepSceneAt(story, 99)).toBe(story.scenes[3])
    })
  )

  it.effect("moves nothing for a reader who asks for less motion, and audits clean", () =>
    Effect.gen(function* () {
      const story = yield* compileDiagramStory("flowchart", base, cues, { reducedMotion: true })
      expect(story.reducedMotion).toBe(true)
      expect(story.audit).toEqual([])
      const moving = yield* compileDiagramStory("flowchart", base, cues, { reducedMotion: false })
      expect(moving.reducedMotion).toBe(false)
      expect(story.scenes).toEqual(moving.scenes)

      // In a cut or a fade every part stands where a picture at rest has it. `~from` is one fading out.
      const rests = new Set(story.scenes.flatMap((scene) => boxes(scene)))
      for (let at = 0; at <= story.timeline.durationMs; at += 20) {
        for (const box of boxes(story.timeline.sample(at))) expect(rests).toContain(box)
      }
    })
  )

  it.effect("reports a cue that doesn't apply by its step, and carries on", () =>
    Effect.gen(function* () {
      const story = yield* compileDiagramStory("flowchart", base, [
        { id: "bad", patch: [{ op: "add", path: "/edges/-", value: { from: "ghost", to: "know" } }] },
        { id: "good", signals: { know: { state: "agree" } } }
      ])
      expect(story.ids).toEqual(["base", "bad", "good"])
      expect(story.problems[0]?.message).toMatch(/^In step bad, /)
      expect(story.models[1]).toEqual(story.models[0])
      expect(story.scenes[2]).not.toEqual(story.scenes[1])
    })
  )

  it.effect("marks types that carry no class, and refuses a base it can't read", () =>
    Effect.gen(function* () {
      const example = resolveDiagramType("pie").guide?.example
      const story = yield* compileDiagramStory("pie", example, [{ id: "one", signals: { Dogs: { state: "agree" } } }])
      expect(story.problems.filter(({ severity }) => severity === "error")).toEqual([])
      expect(story.scenes[1]).not.toEqual(story.scenes[0])
      const refused = yield* Effect.flip(compileDiagramStory("pie", "nonsense", []))
      expect(refused).toBeInstanceOf(DiagramRefused)
    })
  )
})

const boxes = (scene: Scene.Scene): ReadonlyArray<string> =>
  scene.marks.flatMap((mark) => {
    const { x, y } = Scene.bounds([mark])
    return mark.id === undefined ? [] : [`${mark.id.replace("~from", "")} ${Math.round(x)} ${Math.round(y)}`]
  })
