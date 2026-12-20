/** The whole session screen, in every state it can be in. */
import type { AnswerBarOptions } from "@tutor/ui/logic"
import {
  type ArgumentMapOptions,
  type ArgumentMapScene,
  type Beat,
  sceneAt,
  type SessionLayout,
  type SessionShellOptions,
  sessionStage,
  type SessionState
} from "@tutor/ui/session-stage/logic"
import * as Ios from "@tutor/ui/session-stage/native"
import { ArgumentMap, ChoiceAnswer, LevelChange, SessionShell, SessionSummary } from "@tutor/ui/session-stage/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { choiceSample } from "./cont-session-answers.exhibit.ts"
import { sessionKeys, sourceSample, steerAxis, steerSample } from "./cont-session-controls.exhibit.ts"
import { levelChangeSample, summarySample } from "./cont-session-outcomes.exhibit.ts"
import {
  argument,
  beat,
  earlierBeat,
  menuOf,
  pickAxis,
  pickedIn,
  picking,
  SESSION_SURFACES
} from "./cont-session-samples.exhibit.ts"

const COUNT = 5
const NOW = 2
/** Halfway through the sentence, with the example on the stage and nothing lit yet. */
const HALFWAY = 7

const choiceBeat: Beat = {
  ...beat,
  ask: {
    _tag: "Choice",
    says: ["How did the boy come to know it?"],
    choices: [
      { value: "taught", label: "He was taught it" },
      { value: "recalled", label: "He recalled it" }
    ]
  }
}

const layoutOf = ({ surface, variants }: RenderContext<unknown>): SessionLayout => {
  const layout = variantValue(variants, "layout", "surface")
  if (layout === "desktop" || layout === "phone" || layout === "inline") return layout
  return surface === "mcp-inline" ? "inline" : surface === "web-desktop" ? "desktop" : "phone"
}

const sessionState = <M>(ctx: RenderContext<M>): SessionState<M> => {
  const goTo = (state: string) => ctx.onSync({ state })
  switch (ctx.state) {
    case "starting":
      return { _tag: "Starting" }
    case "playing":
      return { _tag: "Playing" }
    case "awaiting-tutor":
      return { _tag: "AwaitingTutor", wait: "waiting" }
    case "tutor-lost":
      return { _tag: "AwaitingTutor", wait: "lost", action: { does: "retry", onPress: goTo("awaiting-tutor") } }
    case "replaying":
      return { _tag: "Replaying", onReturn: goTo("awaiting-answer") }
    case "paused":
      return { _tag: "Paused", onResume: goTo("playing") }
    case "ended":
      return { _tag: "Ended" }
    case "leased":
      return {
        _tag: "LeasedElsewhere",
        holder: { agent: "claude_code", where: "other-agent" },
        onWatch: goTo("playing"),
        onTakeOver: goTo("awaiting-answer")
      }
    case "offline":
      return { _tag: "Offline", onRetry: goTo("awaiting-answer") }
    default:
      return { _tag: "AwaitingAnswer" }
  }
}

const shellSample = <M>(ctx: RenderContext<M>) => {
  const state = sessionState(ctx)
  const replaying = state._tag === "Replaying"
  const shown = replaying
    ? earlierBeat
    : variantValue(ctx.variants, "answer", "stage") === "choices"
      ? choiceBeat
      : beat
  const revealed = state._tag === "Playing" || state._tag === "Paused" ? HALFWAY : undefined
  const scene = sceneAt(shown, revealed)
  const map: ArgumentMapScene = scene._tag === "ArgumentMap" ? scene : argument
  const picked = map.premises.find(({ id }) => id === pickedIn(ctx))
  const answer: AnswerBarOptions<M> = {
    key: `answer:${ctx.instance}`,
    label: "Your answer",
    placeholder: "Press a premise, or type your answer",
    value: "",
    selection: picked === undefined ? undefined : { text: picked.text, onClear: picking(ctx)(null) },
    onUpdate: () => ctx.onSync({}),
    onSubmit: ctx.onSync({ state: "awaiting-tutor" })
  }
  const shell: SessionShellOptions<M> = {
    layout: layoutOf(ctx),
    state,
    agent: "claude_code",
    bar: {
      title: "Meno's paradox",
      source: sourceSample(ctx),
      steer: steerSample(ctx),
      onEnd: ctx.onSync({ state: "ended" }),
      fullscreenHref: "/sessions/meno"
    },
    label: map.label,
    beat: state._tag === "Starting" ? null : shown,
    revealed,
    steps: {
      count: COUNT,
      current: replaying ? NOW - 1 : NOW,
      onStep: (index) => ctx.onSync({ state: index < NOW ? "replaying" : "awaiting-answer" })
    },
    answer,
    keys: sessionKeys,
    mac: true
  }
  const argumentMap: ArgumentMapOptions<M> = {
    key: `map:${ctx.instance}`,
    scene: map,
    state: sessionStage(state),
    selectedId: picked?.id,
    onPress: picking(ctx),
    menu: menuOf(ctx)
  }
  return {
    shell,
    argumentMap,
    // Its own pick is the exhibit's state, so here it only shows the question.
    choices: shown === choiceBeat ? { ...choiceSample({ ...ctx, state: "idle" }), hideLabel: true } : undefined,
    change: variantValue(ctx.variants, "change", "none") === "none" ? undefined : levelChangeSample(ctx),
    summary: summarySample(ctx)
  }
}

export const sessionShellExhibit = defineExhibit({
  id: "session-shell",
  title: "Session shell",
  group: "Screens",
  kind: "screen",
  summary:
    "The session's page: the thing being worked on, the tutor's words at its foot, and one place to answer. No chat.",
  code: ["SessionShell(h, { layout, state, agent, bar, label, beat, revealed, steps, answer, keys }, { scene })"],
  variants: [
    {
      key: "layout",
      label: "Layout",
      defaultValue: "surface",
      options: [
        { value: "surface", label: "The surface's own" },
        { value: "desktop", label: "Desktop" },
        { value: "phone", label: "Phone" },
        { value: "inline", label: "Inline" }
      ]
    },
    {
      key: "answer",
      label: "Question",
      defaultValue: "stage",
      options: [
        { value: "stage", label: "On the stage" },
        { value: "choices", label: "Choices" }
      ]
    },
    {
      key: "change",
      label: "Level change",
      defaultValue: "none",
      options: [
        { value: "none", label: "None" },
        { value: "raised", label: "Raised" },
        { value: "refused", label: "Refused" }
      ]
    },
    pickAxis("picked", "Pressed", [{ value: "p1", label: "Premise 1" }]),
    steerAxis
  ],
  states: [
    { id: "awaiting-answer", label: "Awaiting answer", description: "Press a premise, type, or both." },
    { id: "playing", label: "Playing", description: "The tutor's words come out, and the stage follows them." },
    { id: "awaiting-tutor", label: "Awaiting tutor", description: "Who is thinking takes the caption's place." },
    { id: "tutor-lost", label: "Tutor lost", description: "The answer is saved, and can go again." },
    { id: "replaying", label: "Replaying", description: "An earlier beat, with a way back to now." },
    { id: "paused", label: "Paused", description: "The words stop where they are." },
    { id: "starting", label: "Starting", description: "It holds the stage's space until the first beat." },
    { id: "leased", label: "Leased elsewhere", description: "Another agent has the session." },
    { id: "offline", label: "Offline", description: "The stage stays, with a line that says so." },
    { id: "ended", label: "Ended", description: "The summary takes the stage's place." }
  ],
  surfaces: SESSION_SURFACES,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => {
    const { argumentMap, change, choices, shell, summary } = shellSample(ctx)
    return SessionShell(h, shell, {
      scene: ArgumentMap(h, argumentMap),
      summary: SessionSummary(h, summary),
      ...(change === undefined ? {} : { change: LevelChange(h, change) }),
      ...(choices === undefined ? {} : { choices: ChoiceAnswer(h, choices) })
    })
  },
  renderNative: (h, ctx) => {
    const { argumentMap, change, choices, shell, summary } = shellSample(ctx)
    return Ios.SessionShell(h, shell, {
      scene: Ios.ArgumentMap(h, argumentMap),
      summary: Ios.SessionSummary(h, summary),
      ...(change === undefined ? {} : { change: Ios.LevelChange(h, change) }),
      ...(choices === undefined ? {} : { choices: Ios.ChoiceAnswer(h, choices) })
    })
  }
})
