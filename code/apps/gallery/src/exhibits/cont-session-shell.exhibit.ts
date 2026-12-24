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
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"
import { choiceSample } from "./cont-session-answers.exhibit.ts"
import { sessionKeys, sourceSample, steerAxis, steerSample } from "./cont-session-controls.exhibit.ts"
import { levelChangeSample, summarySample } from "./cont-session-outcomes.exhibit.ts"
import { argument, beat, earlierBeat, menuOf, pickAxis, pickedIn, picking } from "./cont-session-samples.ts"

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

const layoutOf = ({ surface, variants }: Ctx): SessionLayout => {
  const layout = variants["layout"] ?? "surface"
  if (layout === "desktop" || layout === "phone" || layout === "inline") return layout
  return surface === "mcp-inline" ? "inline" : surface === "web-desktop" ? "desktop" : "phone"
}

const sessionStates = (ctx: Ctx): Readonly<Record<string, SessionState<Sync>>> => ({
  starting: { _tag: "Starting" },
  playing: { _tag: "Playing" },
  "awaiting-tutor": { _tag: "AwaitingTutor", wait: "waiting" },
  "tutor-lost": {
    _tag: "AwaitingTutor",
    wait: "lost",
    action: { does: "retry", onPress: ctx.to("awaiting-tutor") }
  },
  replaying: { _tag: "Replaying", onReturn: ctx.to("awaiting-answer") },
  paused: { _tag: "Paused", onResume: ctx.to("playing") },
  ended: { _tag: "Ended" },
  leased: {
    _tag: "LeasedElsewhere",
    holder: { agent: "claude_code", where: "other-agent" },
    onWatch: ctx.to("playing"),
    onTakeOver: ctx.to("awaiting-answer")
  },
  offline: { _tag: "Offline", onRetry: ctx.to("awaiting-answer") }
})

const shellSample = (ctx: Ctx) => {
  const state = sessionStates(ctx)[ctx.state] ?? { _tag: "AwaitingAnswer" as const }
  const replaying = state._tag === "Replaying"
  const shown = replaying ? earlierBeat : ctx.variants["answer"] === "choices" ? choiceBeat : beat
  const revealed = state._tag === "Playing" || state._tag === "Paused" ? HALFWAY : undefined
  const scene = sceneAt(shown, revealed)
  const map: ArgumentMapScene = scene._tag === "ArgumentMap" ? scene : argument
  const picked = map.premises.find(({ id }) => id === pickedIn(ctx))
  const answer: AnswerBarOptions<Sync> = {
    key: ctx.key("answer"),
    label: "Your answer",
    placeholder: "Press a premise, or type your answer",
    value: "",
    selection: picked === undefined ? undefined : { text: picked.text, onClear: picking(ctx)(null) },
    onUpdate: () => ctx.stay,
    onSubmit: ctx.to("awaiting-tutor")
  }
  const shell: SessionShellOptions<Sync> = {
    layout: layoutOf(ctx),
    state,
    agent: "claude_code",
    bar: {
      title: "Meno's paradox",
      course: "Plato's Meno",
      exit: { label: "Back to Plato's Meno", href: "/courses/meno" },
      steer: steerSample(ctx),
      onEnd: ctx.to("ended"),
      fullscreenHref: "/sessions/meno"
    },
    sources: [sourceSample(ctx)],
    label: map.label,
    beat: state._tag === "Starting" ? null : shown,
    revealed,
    steps: {
      count: COUNT,
      current: replaying ? NOW - 1 : NOW,
      onStep: (index) => ctx.to(index < NOW ? "replaying" : "awaiting-answer")
    },
    answer,
    keys: sessionKeys,
    mac: true
  }
  const argumentMap: ArgumentMapOptions<Sync> = {
    key: ctx.key("map"),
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
    choices: shown === choiceBeat ? { ...choiceSample(ctx.with({ state: "idle" })), hideLabel: true } : undefined,
    change: ctx.variants["change"] === "none" ? undefined : levelChangeSample(ctx),
    summary: summarySample(ctx)
  }
}

export const sessionShellExhibit = defineExhibit({
  id: "session-shell",
  title: "Session shell",
  group: "Screens",
  summary:
    "The session's page: the thing being worked on, the tutor's words at its foot, and one place to answer. No chat.",
  code: ["SessionShell(h, { layout, state, agent, bar, label, beat, revealed, steps, answer, keys }, { scene })"],
  variants: [
    axis("layout", "Layout", { surface: "The surface's own", desktop: "Desktop", phone: "Phone", inline: "Inline" }),
    axis("answer", "Question", { stage: "On the stage", choices: "Choices" }),
    axis("change", "Level change", { none: "None", raised: "Raised", refused: "Refused" }),
    pickAxis("picked", "Pressed", [{ value: "p1", label: "Premise 1" }]),
    steerAxis
  ],
  states: {
    "awaiting-answer": ["Awaiting answer", "Press a premise, type, or both."],
    playing: ["Playing", "The tutor's words come out, and the stage follows them."],
    "awaiting-tutor": ["Awaiting tutor", "Who is thinking takes the caption's place."],
    "tutor-lost": ["Tutor lost", "The answer is saved, and can go again."],
    replaying: ["Replaying", "An earlier beat, with a way back to now."],
    paused: ["Paused", "The words stop where they are."],
    starting: ["Starting", "It holds the stage's space until the first beat."],
    leased: ["Leased elsewhere", "Another agent has the session."],
    offline: ["Offline", "The stage stays, with a line that says so."],
    ended: ["Ended", "The summary takes the stage's place."]
  },
  defaultViewport: "desktop",
  ...composed(({ draw }, ctx) => {
    const { argumentMap, change, choices, shell, summary } = shellSample(ctx)
    return draw(SessionShell<Sync>, Ios.SessionShell, shell, {
      scene: draw(ArgumentMap<Sync>, Ios.ArgumentMap, argumentMap),
      summary: draw(SessionSummary<Sync>, Ios.SessionSummary, summary),
      ...(change === undefined ? {} : { change: draw(LevelChange<Sync>, Ios.LevelChange, change) }),
      ...(choices === undefined ? {} : { choices: draw(ChoiceAnswer<Sync>, Ios.ChoiceAnswer, choices) })
    })
  })
})
