import type { Flowchart } from "@effect-diagram/types/types/flowchart/model"
import { Schema } from "effect"
import type { SessionView } from "./SessionFeed.ts"

type ShownBeat = SessionView["beats"][number]

/**
 * What the session picture shows at one moment: the beat's parts visible at the stage's step, its join, and the
 * learner's own answer once there is one. It is the picture query's args, so a new step or a new answer draws again
 * and nothing else does. Host-free: the logic builds it, `SessionPicture` draws it with effect-diagram.
 */
export const PictureNode = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  /** The tutor's signal state, or "own" for the learner's answer. */
  state: Schema.NullOr(Schema.Literals(["agree", "conflict", "attention", "own"]))
})
export type PictureNode = typeof PictureNode.Type

export const PictureInput = Schema.Struct({
  nodes: Schema.Array(PictureNode),
  joins: Schema.Array(Schema.Struct({ from: Schema.Array(Schema.String), to: Schema.String }))
})
export type PictureInput = typeof PictureInput.Type

/** The learner's answer as a node: a beat's own ids are lower case, so an upper-case id can't collide with one. */
export const OWN_ID = "Answer"

/** The picture at `step`: what the stage shows, with the answer last and joined to the conclusion it answers. */
export const pictureOf = (shown: ShownBeat, step: number): PictureInput => {
  const { nodes, joins } = shown.beat.scene
  const visible = nodes.filter((n) => (n.step ?? 0) <= step)
  const ids = new Set(visible.map((n) => n.id))
  const parts: Array<PictureNode> = visible.map((n) => ({ id: n.id, label: n.text, state: stateOf(n.signal?.state) }))
  const answer = shown.answer
  if (answer !== null) {
    // Each part of the answer on its own line (decision 14: no separators).
    const lines = [...(answer.text !== null ? [`“${answer.text}”`] : []), ...answer.pickedText]
    parts.push({ id: OWN_ID, label: lines.join("\n"), state: "own" })
  }
  return {
    nodes: parts,
    joins: joins
      .filter((j) => ids.has(j.to))
      .map((j) => ({ from: j.from.filter((f) => ids.has(f)), to: j.to }))
      .filter((j) => j.from.length > 0)
  }
}

const stateOf = (state: string | undefined): PictureNode["state"] =>
  state === "agree" || state === "conflict" || state === "attention" || state === "own" ? state : null

/** The look's names for each signal state; the own answer is dashed, as the design system draws it. */
const STYLE = {
  agree: { stroke: "success", strokeWidth: "emphasis" },
  conflict: { stroke: "danger", fill: "dangerTint", strokeWidth: "emphasis" },
  attention: { stroke: "warning", strokeWidth: "emphasis" },
  own: { stroke: "accentLine", dash: [5, 4] }
} as const

/** The picture as an effect-diagram flowchart: premises joined to what follows, the answer dotted from it. */
export const flowchartOf = (input: PictureInput): Flowchart => {
  const conclusion = input.joins.at(-1)?.to
  const own = input.nodes.find((n) => n.id === OWN_ID)
  const used = new Set(input.nodes.flatMap((n) => (n.state === null ? [] : [n.state])))
  return {
    nodes: input.nodes.map((n) => ({
      id: n.id,
      label: n.label,
      shape: "round",
      ...(n.state === null ? {} : { class: n.state })
    })),
    edges: [
      ...input.joins.flatMap((j) => j.from.map((from) => ({ from, to: j.to }))),
      ...(own !== undefined && conclusion !== undefined ? [{ from: conclusion, to: OWN_ID, line: "dotted" as const }] : [])
    ],
    look: { rules: [...used].map((state) => ({ when: { class: state }, set: STYLE[state] })) }
  }
}
