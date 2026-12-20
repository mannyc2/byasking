/** One lesson on Meno 80d that the session's exhibits share, and the helpers they all need. Not an exhibit itself. */
import type { SurfaceId } from "../core/surfaces.ts"
import type { RenderContext } from "../core/exhibit.ts"
import type { ItemAction } from "@tutor/ui/logic"
import type { ArgumentMapScene, Beat, ScenePart, StageMenu, StageState } from "@tutor/ui/session-stage/logic"
import { CONCLUSION, EXAMPLES, PREMISES } from "./session-stage.beats.ts"

export const SESSION_SURFACES: ReadonlyArray<SurfaceId> = ["web-desktop", "mcp-inline", "web-phone", "ios"]

const NONE = "none"

export const example: ScenePart = {
  id: "example",
  text: EXAMPLES.half,
  madeBy: "learner",
  name: "your example"
}

export const reading: ScenePart = {
  id: "reading",
  text: "Meno leaves out knowing something in part.",
  madeBy: "tutor",
  signal: { state: "attention" },
  why: "You said the word was on the tip of your tongue."
}

export const argument: ArgumentMapScene = {
  _tag: "ArgumentMap",
  label: "Meno's argument",
  layout: "converging",
  premises: PREMISES.map(({ id, label }) => ({ id, text: label, madeBy: "source" })),
  conclusion: { id: "conclusion", text: CONCLUSION, madeBy: "source" }
}

/** The lesson's third beat: the words light the first premise as they name it. */
export const beat: Beat = {
  id: "beat-3",
  says: [
    "Your example sits between the two. So ",
    { text: "the first premise", signal: { link: "link1" } },
    " leaves something out."
  ],
  scene: { ...argument, additions: [{ under: "p1", part: example }] },
  cues: [
    { _tag: "Show", word: 3, part: "example" },
    { _tag: "Mark", word: 10, part: "p1", signal: { link: "link1" } }
  ],
  ask: { _tag: "Stage", says: ["Which premise would Meno try to defend now?"] }
}

/** The beat before it, which the exhibits replay. */
export const earlierBeat: Beat = {
  id: "beat-2",
  says: ["Think of a word on the tip of your tongue. Do you know it, or not?"],
  scene: argument,
  cues: []
}

/** A part the learner pressed, kept in the exhibit's `picked` variant. */
export const pickedIn = (ctx: Pick<RenderContext<unknown>, "variants">, key = "picked"): string | undefined => {
  const value = ctx.variants[key]
  return value === undefined || value === NONE ? undefined : value
}

export const picking =
  <M>(ctx: RenderContext<M>, key = "picked") =>
  (value: string | null): M =>
    ctx.onSync({ variants: { ...ctx.variants, [key]: value ?? NONE } })

/** The menus of a scene's parts, with the open one in the `menu` variant. */
export const menuOf = <M>(ctx: RenderContext<M>): StageMenu<M> => {
  const show = picking(ctx, "menu")
  return {
    open: pickedIn(ctx, "menu") ?? null,
    onToggle: (part, open) => show(open ? part : null),
    onPick: (_part: string, _action: ItemAction) => show(null)
  }
}

/** A variant for something that's picked by pressing it. */
export const pickAxis = (key: string, label: string, options: ReadonlyArray<{ value: string; label: string }>) => ({
  key,
  label,
  defaultValue: NONE,
  options: [{ value: NONE, label: "None" }, ...options]
})

/** The stage's states as an exhibit lists them. */
export const STAGE_STATES: ReadonlyArray<{
  readonly id: StageState
  readonly label: string
  readonly description: string
}> = [
  { id: "resting", label: "Resting", description: "Nothing is pointed at, so every part is at full strength." },
  { id: "focusing", label: "Focusing", description: "What the caption doesn't point at steps back to 35%." },
  { id: "answering", label: "Answering", description: "Every part can be pressed as an answer." },
  { id: "replaying", label: "Replaying", description: "An earlier beat as it was. Nothing can be pressed." }
]

export const toStageState = (state: string): StageState => STAGE_STATES.find(({ id }) => id === state)?.id ?? "resting"
