/** A lesson on Meno's argument, for the session's components on every surface. */
import { DateTime } from "effect"
import type * as logic from "../../src/session-stage.logic.ts"
import { type Sent, send } from "./hosts.ts"

export const now = DateTime.makeZonedUnsafe("2026-12-19T10:20:00Z", { timeZone: "Europe/Athens" })

export const argument: logic.ArgumentMapScene = {
  _tag: "ArgumentMap",
  label: "Meno's argument",
  layout: "converging",
  premises: [
    { id: "p1", text: "You either know it or you do not.", madeBy: "source" },
    { id: "p2", text: "If you know it, you need not inquire.", madeBy: "source", signal: { link: "link1" } },
    { id: "p3", text: "He leaves out half knowing.", madeBy: "tutor", name: "this reading" }
  ],
  conclusion: { id: "end", text: "So inquiry is impossible.", madeBy: "source" },
  additions: [
    {
      under: "p1",
      part: { id: "mine", text: "The word on the tip of my tongue.", madeBy: "learner", signal: { link: "link2" } }
    }
  ]
}

export const code: logic.CodeWalkScene = {
  _tag: "CodeWalk",
  label: "When a review comes next",
  firstLine: 12,
  lines: ["const next = () => {", "  return strength * 2", "}"].map((text) => ({ tokens: [{ kind: "plain", text }] })),
  note: { line: 13, part: { id: "note", text: "This doubles the wait.", madeBy: "tutor" } }
}

export const beat: logic.Beat = {
  id: "beat-1",
  says: ["One two ", { text: "three", signal: { link: "link1" } }, " four."],
  scene: argument,
  cues: [
    { _tag: "Mark", word: 4, part: "p2", signal: null },
    { _tag: "Mark", word: 3, part: "p1", signal: { link: "link1" } },
    { _tag: "Show", word: 2, part: "mine" }
  ],
  ask: { _tag: "Words", says: ["Which one?"] }
}

export const shellOptions = (
  state: logic.SessionState<Sent>,
  o: Partial<logic.SessionShellOptions<Sent>> = {}
): logic.SessionShellOptions<Sent> => ({
  layout: "desktop",
  state,
  agent: "claude_code",
  bar: {
    title: "Meno's paradox",
    steer: { key: "steer", open: false, onEmit: (event) => send(JSON.stringify(event)) },
    onEnd: send("ended")
  },
  label: argument.label,
  beat,
  steps: { count: 5, current: 1, onStep: (index) => send(`step ${index}`) },
  answer: {
    key: "answer",
    label: "Your answer",
    placeholder: "Type your answer",
    value: "The first",
    onUpdate: send,
    onSubmit: send("sent")
  },
  keys: [{ key: " ", label: "Pause" }],
  ...o
})

export const everyState: ReadonlyArray<logic.SessionState<Sent>> = [
  { _tag: "Starting" },
  { _tag: "Playing" },
  { _tag: "AwaitingAnswer" },
  { _tag: "AwaitingTutor", wait: "lost", action: { does: "retry", onPress: send("retried") } },
  { _tag: "Replaying", onReturn: send("returned") },
  { _tag: "Paused", onResume: send("resumed") },
  { _tag: "Ended" },
  {
    _tag: "LeasedElsewhere",
    holder: { agent: "cursor", where: "other-agent" },
    onWatch: send("watched"),
    onTakeOver: send("took over")
  },
  { _tag: "Offline" }
]

export const choiceOptions = (
  state: logic.ChoiceAnswerState,
  form: "onStage" | "list" = "onStage"
): logic.ChoiceAnswerOptions<Sent> => ({
  key: "choice",
  label: "How did he know?",
  form,
  state,
  choices: [
    { value: "taught", label: "He was taught" },
    { value: "recalled", label: "He recalled it" }
  ],
  onPick: (value) => send(`picked ${value}`),
  onSubmit: send("sent")
})
