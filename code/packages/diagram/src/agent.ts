/**
 * The engine's verbs for an agent, over every type it draws and in the tutor's look: find a type for a need, check,
 * draw, edit and compare a diagram, and list where a part can be dragged. Each answer carries a `ref`, so the next call
 * can name the diagram rather than send it again. A mistake comes back as a problem in the answer, never as a failure.
 */
import * as Agent from "@effect-diagram/agent/Agent"
import * as Layers from "@effect-diagram/board/Layers"
import * as Diagram from "@effect-diagram/core/Diagram"
import * as Look from "@effect-diagram/scene/Look"
import * as Types from "@effect-diagram/types/Types"
import { signalMeaning } from "@tutor/design-system/options"
import { Effect, Layer } from "effect"
import * as Skill from "effect/ai/Skill"
import { resolveDiagramType } from "./engine.ts"
import { SIGNAL_NAMES, tutorLook } from "./look.ts"
import { isStrike } from "./problem.ts"
import { simpleToFlowchart } from "./simple.ts"
import { DIAGRAM_TYPES, type DiagramSource, type DiagramTypeName } from "./types.ts"

/** A diagram to act on: a source, or the `ref` an earlier answer gave it. */
export type AgentDiagram = DiagramSource | { readonly ref: string }

const inputOf = (diagram: AgentDiagram): Agent.Input => {
  if ("ref" in diagram) return { ref: Agent.RefId.make(diagram.ref) }
  if (diagram._tag === "Mermaid") return diagram.text
  const { name } = resolveDiagramType(diagram._tag === "Simple" ? "flowchart" : diagram.type)
  return { type: name, model: diagram._tag === "Simple" ? simpleToFlowchart(diagram) : diagram.model }
}

/** Every type served, and the tutor's look around each drawing. */
const served = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
  effect.pipe(Effect.provideService(Diagram.Types, Types.all), Effect.provideService(Look.Current, tutorLook))

/**
 * What the verbs need where there is no browser: fonts and their measure, and the refs of recent diagrams in memory. A
 * host that draws PNGs adds its own `Png.Rasterizer`.
 */
export const agentLayer = (options?: Agent.RefsOptions): Layer.Layer<Agent.Requirements> =>
  Layer.mergeAll(Agent.refs(options), Layers.headless)

/** The types that suit a need, in words: "messages between two people over time". */
export const guideNeed = (need: string): Effect.Effect<Agent.GuideResult> => served(Agent.guide({ need }))

/** How to write one type: its JSON Schema, an example, and the problems a check can find. */
export const guideType = (type: DiagramTypeName): Effect.Effect<Agent.GuideResult> =>
  served(Agent.guide({ type: resolveDiagramType(type).name }))

/** Checks a diagram: every problem, most with the patch that fixes it. */
export const agentCheck = (
  diagram: AgentDiagram,
  options: { readonly reply?: Agent.Reply } = {}
): Effect.Effect<Agent.CheckResult, never, Agent.Requirements> =>
  served(Agent.check({ diagram: inputOf(diagram), ...options }))

/** Draws a diagram to look at, as SVG unless asked otherwise, mended first where its model has mistakes. */
export const agentDraw = (
  diagram: AgentDiagram,
  { as = "svg", ...options }: Omit<Agent.DrawParams, "diagram" | "look"> = {}
): Effect.Effect<Agent.DrawResult, never, Agent.Requirements> =>
  served(Agent.draw({ diagram: inputOf(diagram), as, ...options })).pipe(
    Effect.map((result) => ({ ...result, problems: result.problems.filter((problem) => !isStrike(problem)) }))
  )

/** A change to a diagram: a JSON Patch, or lines that each put one part in place (`-key` removes one). */
export type AgentChange = { readonly ops: NonNullable<Agent.EditParams["ops"]> } | { readonly lines: string }

/** Edits a diagram, whole or not at all, with the patch that takes it back. */
export const agentEdit = (
  diagram: AgentDiagram,
  change: AgentChange,
  options: { readonly reply?: Agent.Reply } = {}
): Effect.Effect<Agent.EditResult, never, Agent.Requirements> =>
  served(Agent.edit({ diagram: inputOf(diagram), ...change, ...options }))

/** What changed between two diagrams of one type, in words and as a patch. */
export const agentDiff = (
  before: AgentDiagram,
  after: AgentDiagram
): Effect.Effect<Agent.DiffResult, never, Agent.Requirements> =>
  served(Agent.diff({ before: inputOf(before), after: inputOf(after) }))

/** Every place a learner could drag a part to on a board, with the patch each drop makes. */
export const agentMoves = (
  diagram: AgentDiagram,
  part: string
): Effect.Effect<Agent.MovesResult, never, Agent.Requirements> =>
  served(Agent.moves({ diagram: inputOf(diagram), part }))

const SIGNALS = `## Signals

In a type whose parts take a \`class\`, a class marks what a part means to the lesson, and the tutor's look draws it:

${SIGNAL_NAMES.map((name) => `- \`sig-${name}\`: ${signalMeaning[name]}`).join("\n")}

Give a part at most one link and one state. Use a link for the thing a phrase of yours and a part share, three at most
in one picture. \`made-source\` marks what the text itself says, which a learner can't change; \`made-learner\` marks
what the learner made.`

/**
 * The skill that teaches an agent these verbs, as Markdown: the loop to follow, the types it may draw, and how to mark
 * a part with a signal. \`guideType\` gives each type's own page, so this stays short enough to load whole.
 */
export const diagramSkillText = (types: ReadonlyArray<DiagramTypeName> = DIAGRAM_TYPES): string => {
  const skill = Agent.skill(types.map(resolveDiagramType))
  return `${Skill.toFiles(skill)["SKILL.md"].trimEnd()}\n\n${SIGNALS}\n`
}
