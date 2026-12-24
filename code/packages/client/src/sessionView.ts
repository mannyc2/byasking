/** What a session's screen draws, as the props of the parts that draw it on every host. */
import type { StageBeat, SteerSignal } from "@tutor/domain/beat"
import type { AnswerBarOptions, CitationOptions } from "@tutor/ui/logic"
import { captionText } from "@tutor/ui/logic"
import type {
  ChoiceAnswerOptions,
  ConfidencePickerOptions,
  LevelChangeOptions,
  Scene,
  StageContext,
  Steer,
  SteerEvent,
  TutorWait
} from "@tutor/ui/session-stage/logic"
import { isAnswer } from "./session.ts"
import { Panel, type SessionCore, SessionMessage as Message } from "./sessionModel.ts"
import { type OnStage, passageOn, type Shown, stageOf } from "./sessionStage.ts"

type M = typeof Message.Type
type SceneOf<Tag extends Scene["_tag"]> = Extract<Scene, { readonly _tag: Tag }>

/** The shell's state. `waiting` is how the wait goes while the tutor has the answer. */
export const shellState = <W extends { readonly wait: TutorWait }>({ standing }: Shown, waiting: W) => {
  switch (standing) {
    case "Replaying":
      return { _tag: standing, onReturn: Message.Returned() } as const
    case "Paused":
      return { _tag: standing, onResume: Message.PressedPlay() } as const
    case "AwaitingTutor":
      return { _tag: standing, ...waiting } as const
    default:
      return { _tag: standing } as const
  }
}

const toggle = (panel: Panel) => (open: boolean) => Message.Toggled({ panel, open })

/** What every scene takes: its key, what can be pressed on it, and the menu of its parts. */
export const stageProps = (
  { draft, panel }: SessionCore,
  { on, standing }: Shown
): StageContext<M> & { readonly key: string } => {
  // Where the question has choices, they are the answer, so a part of the stage isn't.
  const takesParts = standing === "AwaitingAnswer" && on.beat.ask?._tag !== "Choice"
  return {
    key: on.beat.id,
    state: stageOf(standing),
    ...(takesParts ? { onPress: (part: string | null) => Message.PressedPart({ part }) } : {}),
    ...(standing === "Replaying" || draft.picked === null ? {} : { selectedId: draft.picked }),
    menu: {
      open: panel?._tag === "Menu" ? panel.part : null,
      onToggle: (part, open) => Message.Toggled({ panel: Panel.Menu({ part }), open }),
      onPick: (part, action) => Message.PickedAction({ part, action })
    }
  }
}

export const passageProps = ({ draft: { span } }: SessionCore, { on, standing }: Shown) => {
  const passage = passageOn(on)
  if (passage === undefined) return undefined
  const picking = standing === "AwaitingAnswer"
  return {
    key: on.beat.id,
    ...passage,
    ...(picking ? { onPress: (ref: string) => Message.PressedUnit({ ref }) } : {}),
    state: !picking
      ? ({ _tag: "Reading" } as const)
      : span === null
        ? ({ _tag: "Selecting" } as const)
        : ({ _tag: "Selected", ...span } as const)
  }
}

export const diagramProps = (model: SessionCore, { label }: Scene) => ({
  label,
  outlineOpen: model.outline,
  onToggleOutline: (open: boolean) => Message.ToggledOutline({ open })
})

/** An artifact's blocks, with the answer that's picked, or the one the tutor has. */
export const artifactProps = (
  { draft }: SessionCore,
  { live, on, standing }: Shown,
  scene: SceneOf<"ArtifactBlocks">
) => {
  const sent = standing === "AwaitingTutor" && on.source !== undefined ? live.stage.pendingAnswer : null
  const [block, value] = sent === null ? [draft.picked, draft.choice] : [sent.pickedNodeId, sent.pickedChoice]
  return {
    label: scene.label,
    size: "full",
    artifact: { _tag: sent === null ? "Ready" : "Answered", artifact: scene },
    answers: typeof block === "string" && typeof value === "string" ? { [block]: value } : {},
    onAnswer: (into: string, picked: string) => Message.PickedChoice({ block: into, value: picked })
  } as const
}

/** The tutor's reading of what the learner said, under the part it's about or under the scene. */
export const guessProps = (model: SessionCore, { on, standing }: Shown) => {
  const guess = on.source?.guess
  if (guess === undefined || standing === "Replaying") return undefined
  const { lead, readings, under, value } = guess
  return {
    key: `${on.beat.id}:guess`,
    under,
    lead,
    readings,
    value: model.reading ?? value,
    onChange: (next: string) => Message.ChangedReading({ value: next })
  }
}

export const answerBarProps = (
  { draft, error }: SessionCore,
  o: Pick<AnswerBarOptions<M>, "key" | "placeholder" | "sending"> & { readonly selection: string | undefined }
) => ({
  ...o,
  label: "Your answer",
  value: draft.text,
  selection: o.selection === undefined ? undefined : { text: o.selection, onClear: Message.ClearedPick() },
  error: error ?? undefined,
  onUpdate: (text: string) => Message.Typed({ text }),
  onSubmit: Message.PressedSend()
})

const placeholders = {
  Words: "type your answer",
  Stage: "a part of it, or type your answer",
  Passage: "a passage, or type your answer"
}

/** What an empty answer bar says. `press` is what pressing is called on this host. */
export const placeholderFor = ({ beat: { ask, scene } }: OnStage, press: string) => {
  if (ask === undefined) return "Say something back"
  const kind = scene._tag === "Passage" ? "Passage" : ask._tag === "Stage" ? "Stage" : "Words"
  return kind === "Words" ? "Type your answer" : `${press} ${placeholders[kind]}`
}

interface Choices {
  readonly choice: ChoiceAnswerOptions<M> | undefined
  readonly sure: ConfidencePickerOptions<M> | undefined
  readonly error: string | null
}

/** The choices to press, with the learner's own marked. A stored question has more to say about each than the beat does. */
const choiceOf = (
  { draft, sending }: SessionCore,
  { on }: Shown,
  sent: string | undefined
): ChoiceAnswerOptions<M> | undefined => {
  const { ask } = on.beat
  if (ask?._tag !== "Choice") return undefined
  const stored = on.source?.ask?._tag === "Choice" ? on.source.ask.choices : undefined
  const value = sent ?? draft.choice
  return {
    key: "choice",
    label: captionText({ says: ask.says }),
    hideLabel: true,
    form: stored?.some(({ detail }) => detail !== undefined) === true ? "list" : "onStage",
    choices: stored ?? ask.choices,
    state: value === null ? { _tag: "Idle" } : { _tag: sending || sent !== undefined ? "Submitted" : "Picked", value },
    onPick: (picked) => Message.PickedChoice({ block: null, value: picked }),
    onSubmit: Message.PressedSend()
  }
}

/** How sure the learner is, asked once they have an answer and it isn't on its way. */
const sureOf = ({ draft, sending }: SessionCore, busy: boolean): ConfidencePickerOptions<M> | undefined => {
  const { sure } = draft
  if (sending || busy || sure === "skipped" || !isAnswer(draft)) return undefined
  return {
    key: "sure",
    state: sure === "asking" ? { _tag: "Asking" } : { _tag: "Picked", confidence: sure },
    onPick: (confidence) => Message.PickedSure({ sure: confidence }),
    onSkip: Message.PickedSure({ sure: "skipped" })
  }
}

/**
 * The question's choices, and how sure the learner is once they have an answer. `busy` is a turn of our own tutor's on
 * its way. With choices there's no answer bar to say an error in, so it comes with them.
 */
export const choicesProps = (model: SessionCore, shown: Shown, busy = false): Choices => {
  const { live, on, standing } = shown
  const { ask } = on.beat
  const waits = standing === "AwaitingTutor" && on.source !== undefined && !busy
  return {
    choice: choiceOf(model, shown, waits ? live.stage.pendingAnswer?.pickedChoice : undefined),
    sure: ask === undefined ? undefined : sureOf(model, busy),
    error: ask?._tag === "Choice" ? model.error : null
  }
}

const steers: Record<Steer, SteerSignal> = { harder: "harder", easier: "easier", tell: "just_tell_me" }
/** What the screen says of a steer the tutor hasn't answered yet. */
export const steered: Record<SteerSignal, string> = {
  harder: "You asked for something harder.",
  easier: "You asked for something easier.",
  just_tell_me: "You asked to just be told."
}

export const steerMenu = ({ panel }: SessionCore) => ({
  key: "steer",
  open: panel?._tag === "Steer",
  onEmit: (event: SteerEvent) =>
    event._tag === "ToggledSteer" ? toggle(Panel.Steer())(event.open) : Message.Steered({ signal: steers[event.steer] })
})

export const citationsOf = ({ panel }: SessionCore, { on }: Shown): ReadonlyArray<CitationOptions<M>> =>
  (on.source?.citations ?? []).map((citation, index) => ({
    ...citation,
    key: `source:${index}`,
    open: panel?._tag === "Source" && panel.index === index,
    onToggle: toggle(Panel.Source({ index }))
  }))

/** What the beat quotes, as what a reason rests on. */
export const evidenceIn = ({ source }: { readonly source: StageBeat | undefined }) =>
  (source?.citations ?? []).flatMap(({ passage, title }) =>
    passage === undefined ? [] : [{ quote: passage, from: title }]
  )

export const NO_REASON = "The tutor didn't give a reason."
export const closeWhy = (part: string | undefined) => toggle(Panel.Why({ part: part ?? "" }))(false)

export const levelNews = ({ news }: SessionCore): LevelChangeOptions<M> => ({
  key: "level",
  state: news?.settled === true ? "settled" : "shown",
  news:
    news === null
      ? null
      : { skill: news.skill, from: news.from, to: news.to, change: news.to > news.from ? "raised" : "lowered" }
})
