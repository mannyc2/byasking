/**
 * A beat's cues as a storyboard: a first picture, then each step's change to it, drawn once and played on one seekable
 * timeline. A cue that marks a part, shows one or edits the diagram is a step, so a learner can watch the steps, scrub
 * through them, or jump to any one of them at once.
 */
import * as Diagram from "@effect-diagram/core/Diagram"
import * as Story from "@effect-diagram/core/Story"
import * as Part from "@effect-diagram/doc/Part"
import * as Patch from "@effect-diagram/doc/Patch"
import type { TransitionOptions } from "@effect-diagram/morph/Transition"
import * as Motion from "@effect-diagram/motion/Motion"
import * as Preferences from "@effect-diagram/motion/Preferences"
import type * as Look from "@effect-diagram/scene/Look"
import type * as Scene from "@effect-diagram/scene/Scene"
import type { TextMetrics } from "@effect-diagram/text/Text"
import type { Signal } from "@tutor/design-system/options"
import { Effect, Option, Predicate, Result, SubscriptionRef } from "effect"
import {
  type AnyDiagram,
  applyPatch,
  decodeModel,
  type DiagramDrawOptions,
  encodeModel,
  refusedDraw,
  resolveDiagramType
} from "./engine.ts"
import { partKey, signalOfClass, signalRules, tutorLook } from "./look.ts"
import { type DiagramRefused, toProblems } from "./problem.ts"
import type { DiagramPatch, DiagramProblem, DiagramTypeName } from "./types.ts"

/** One cue, or several that land together. Everything it changes stays changed until a later step changes it again. */
export interface DiagramStep {
  /** Names the step on the timeline. Each step's is its own. */
  readonly id: string
  /** What it edits. A patch that does not apply changes nothing and is reported. */
  readonly patch?: DiagramPatch | undefined
  /** The signals it gives, by part. Null takes one away. */
  readonly signals?: Readonly<Record<string, Signal | null>> | undefined
  /** The parts it brings in: each is left undrawn until then. */
  readonly shows?: ReadonlyArray<string> | undefined
  /** How long it rests before the next, in ms. */
  readonly hold?: number | undefined
}

export interface DiagramStoryOptions extends DiagramDrawOptions {
  /** How long each step rests, in ms, when it names no time of its own. */
  readonly hold?: number | undefined
  /** Whether to cut between steps. The reader's own preference unless given. */
  readonly reducedMotion?: boolean | undefined
}

export interface DiagramStory {
  readonly type: DiagramTypeName
  /** `base`, then each step's id: how many pictures there are, and each one's label on the timeline. */
  readonly ids: ReadonlyArray<string>
  /** Each picture at rest, in the same order. */
  readonly scenes: ReadonlyArray<Scene.Scene>
  /** Each picture's model as JSON, in the same order. */
  readonly models: ReadonlyArray<unknown>
  /** The steps played in order. Seek it with `sample(ms)`, or play it with `Motion.player`. */
  readonly timeline: Motion.Timeline
  readonly reducedMotion: boolean
  /** Steps that did not apply, and what drawing each picture found. */
  readonly problems: ReadonlyArray<DiagramProblem>
  /** What the timeline's frames show wrong, and when: text too small to read or outside the picture. */
  readonly audit: ReadonlyArray<Motion.Finding>
}

const BASE = "base"

const prefersReduced: Effect.Effect<boolean> = Effect.flatMap(
  Effect.serviceOption(Preferences.Preferences),
  Option.match({
    onNone: () => Effect.succeed(false),
    onSome: ({ reducedMotion }) => SubscriptionRef.get(reducedMotion)
  })
)

/** The signals a model's parts carry as classes, and the patch that takes those classes off. */
const liftSignals = (
  diagram: AnyDiagram,
  encoded: unknown
): { readonly signals: ReadonlyMap<string, Signal>; readonly patch: Patch.Patch } => {
  const signals = new Map<string, Signal>()
  const patch: Array<Patch.Operation> = []
  for (const keying of diagram.collections) {
    for (const [key, element] of Part.keyed(encoded, keying)) {
      const classes = Predicate.isObject(element) ? element["class"] : undefined
      const signal = typeof classes === "string" ? signalOfClass(classes) : undefined
      if (typeof classes !== "string" || signal === undefined) continue
      signals.set(key, signal)
      const path = Part.pointer([keying.key, key, "class"])
      const rest = classes.split(/\s+/).filter((name) => !name.startsWith("sig-"))
      patch.push(rest.length === 0 ? { op: "remove", path } : { op: "replace", path, value: rest.join(" ") })
    }
  }
  return { signals, patch }
}

/** What the steps have done so far: the signals given, and the parts still to come. */
interface Progress {
  readonly signals: ReadonlyMap<string, Signal>
  readonly hidden: ReadonlySet<string>
}

/** The lines that join a part still to come, which wait for it. */
const waiting = (diagram: AnyDiagram, encoded: unknown, hidden: ReadonlySet<string>): ReadonlyArray<string> =>
  diagram.collections.flatMap((keying) =>
    Part.keyed(encoded, keying).flatMap(([key, element]) => {
      const ends = Predicate.isObject(element) ? (keying.ends ?? []).map((end) => element[end]) : []
      return ends.some((end) => typeof end === "string" && hidden.has(end)) ? [key] : []
    })
  )

/**
 * The model with words for only what is drawn so far, since a screen reader hears a picture's description: named there,
 * a part still to come would be given away. Words the model brings of its own stay.
 */
const withWords = (type: DiagramTypeName, model: unknown, { hidden }: Progress): unknown => {
  if (hidden.size === 0 || !Predicate.isObject(model) || typeof model["description"] === "string") return model
  const diagram = resolveDiagramType(type)
  const encoded = encodeModel(type, model)
  const gone = new Set([...hidden, ...waiting(diagram, encoded, hidden)])
  const patch = diagram.collections.flatMap((keying) =>
    Part.keyed(encoded, keying).flatMap(([key]) =>
      gone.has(key) ? [{ op: "remove", path: Part.pointer([keying.key, key]) } as const] : []
    )
  )
  const description = Result.match(Patch.applyUnknown(diagram)(encoded, patch), {
    // Without those parts nothing the type can describe is left yet.
    onFailure: () => diagram.name,
    onSuccess: (rest) => Diagram.describe(diagram, rest)
  })
  return { ...model, description }
}

const lookOf = (diagram: AnyDiagram, encoded: unknown, { hidden, signals }: Progress): Look.Override => ({
  rules: [
    ...signalRules(Object.fromEntries(signals)),
    ...(hidden.size === 0
      ? []
      : [{ when: { ids: [...hidden, ...waiting(diagram, encoded, hidden)] }, set: { hidden: true } }])
  ]
})

const advance = (from: Progress, { shows = [], signals = {} }: DiagramStep): Progress => {
  const next = new Map(from.signals)
  for (const [id, signal] of Object.entries(signals)) {
    if (signal === null) next.delete(partKey(id))
    else next.set(partKey(id), signal)
  }
  const shown = new Set(shows.map(partKey))
  return { signals: next, hidden: new Set([...from.hidden].filter((id) => !shown.has(id))) }
}

/**
 * Draws a first picture and one for each step, and the timeline between them. A signal the model carries as a class
 * can be changed or taken away by a step like any other. When the reader asks for less motion, the timeline cuts or
 * fades where it would have moved.
 */
export const compileDiagramStory = (
  type: DiagramTypeName,
  baseModel: unknown,
  steps: ReadonlyArray<DiagramStep>,
  { hold, look = tutorLook, reducedMotion, width }: DiagramStoryOptions = {}
): Effect.Effect<DiagramStory, DiagramRefused, TextMetrics> =>
  Effect.gen(function* () {
    const diagram = resolveDiagramType(type)
    const given = yield* Effect.fromResult(decodeModel(type, baseModel))
    const lifted = liftSignals(diagram, encodeModel(type, given))
    const first = diagram.differ.patch(given, lifted.patch)
    const transition: TransitionOptions = { duration: look.motion.duration, curve: look.motion.easing }

    let progress: Progress = {
      signals: lifted.signals,
      hidden: new Set(steps.flatMap(({ shows = [] }) => shows.map(partKey)))
    }
    let model = first
    const models = [encodeModel(type, first)]
    let story = Story.make(diagram, withWords(type, first, progress), {
      id: BASE,
      look: lookOf(diagram, models[0], progress)
    })
    const refused: Array<DiagramProblem> = []
    for (const step of steps) {
      progress = advance(progress, step)
      const applied = applyPatch(type, model, step.patch ?? [])
      if (Result.isSuccess(applied)) model = applied.success.next
      else {
        const said = applied.failure.problems
        refused.push(...said.map((problem) => ({ ...problem, message: `In step ${step.id}, ${problem.message}` })))
      }
      const encoded = encodeModel(type, model)
      models.push(encoded)
      const told = withWords(type, model, progress)
      story = Story.step(story, step.id, () => told, {
        look: lookOf(diagram, encoded, progress),
        transition,
        ...(step.hold === undefined ? {} : { hold: step.hold })
      })
    }
    const compiled = yield* Effect.mapError(
      Story.compile(story, {
        look,
        ...(width === undefined ? {} : { width }),
        ...(hold === undefined ? {} : { hold })
      }),
      refusedDraw(type)
    )
    const reduced = reducedMotion ?? (yield* prefersReduced)
    const timeline = reduced ? Motion.reduced(compiled.timeline) : compiled.timeline
    // The story audits the timeline that moves; the one that cuts needs its own. Unstable for films' sake alone.
    // @effect-diagnostics-next-line unstableApiUsage:off
    const audit = reduced ? Motion.audit(timeline) : compiled.audit
    return {
      type,
      ids: compiled.ids,
      scenes: compiled.scenes,
      models,
      timeline,
      reducedMotion: reduced,
      problems: [...refused, ...toProblems(compiled.problems)],
      audit
    }
  })

/**
 * The picture after a number of steps: 0 is the first picture, before any. Past either end it is the nearest, so a
 * scrub that overshoots still shows one. It is already drawn, so nothing is awaited and nothing moves.
 */
export const stepSceneAt = ({ scenes, timeline }: DiagramStory, stepIndex: number): Scene.Scene =>
  scenes[Math.min(Math.max(Math.trunc(stepIndex), 0), scenes.length - 1)] ?? timeline.sample(0)
