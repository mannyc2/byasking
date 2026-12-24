/**
 * What each thing that happens on a session's screen changes, and what the screen says of it. Each app has its own
 * component, since what it reads and how our own tutor's turns reach it differ, and builds it from these.
 */
import type { CourseView } from "@tutor/core/views"
import type { EventId, SessionHandle, SkillId } from "@tutor/domain"
import { type AnswerContent, AnswerText, type BeatId, NodeId, type SteerSignal } from "@tutor/domain/beat"
import { type PassageState, pressUnit } from "@tutor/ui/corpus/logic"
import type { SessionSummaryContent } from "@tutor/ui/session-stage/logic"
import { DateTime, Equal, Schema } from "effect"
import type { AsyncResult } from "effect/reactivity"
import { Command } from "effect/ui"
import {
  type Core,
  type Draft,
  emptyDraft,
  type Levels,
  type News,
  type PartAction,
  type Panel,
  type SessionCore,
  SessionMessage,
  untouched
} from "./sessionModel.ts"
import { nameOf, type OnStage, type Shown } from "./sessionStage.ts"
import { type LiveCourse, RemoveOwnNode, SendSteer } from "./stage.ts"

/** Every word of what's on the stage is out. */
export const ALL_OUT = Number.MAX_SAFE_INTEGER

/** The level that moved since the screen last looked, if one did. */
const movedLevel = (levels: Levels, { skills }: CourseView): News => {
  for (const { level, name, skillId } of skills) {
    const from = levels[skillId]
    if (from !== undefined && from !== level) return { skill: name, from, to: level, settled: false }
  }
  return null
}

/** News is said in full until the next beat, in a line for that one, and then it's old. */
export const aged = (news: News): News => (news === null || news.settled ? null : { ...news, settled: true })

export const levelsOf = ({ skills }: CourseView): Levels =>
  Object.fromEntries(skills.map(({ level, skillId }) => [skillId, level]))

/** What each reading of the course says. News waits for the next beat to grow old: `newBeat` says one came. */
export const heardCourse = (model: SessionCore, { connected, course }: LiveCourse, newBeat: boolean) => ({
  levels: levelsOf(course),
  reached: model.reached || connected,
  news: movedLevel(model.levels, course) ?? (newBeat ? aged(model.news) : model.news)
})

/** What a new beat clears away. `whole` shows it with every word out. */
export const freshBeat = <Id extends string>(
  model: SessionCore & { readonly beatId: Id | null; readonly viewing: Id | null },
  beatId: Id | null,
  { stage }: LiveCourse,
  whole = false
) => {
  const sent: string | undefined = stage.pendingAnswer?.beatId
  return {
    ...untouched,
    beatId,
    // Someone looking back stays there. The beat starts once they return.
    viewing: model.beatId === null ? null : model.viewing,
    // A beat that's answered already has been heard, so a screen opened again doesn't say it from the start.
    revealed: whole || sent === beatId ? ALL_OUT : 0,
    // What they were writing is still theirs. What they pressed was on the last beat.
    draft: { ...emptyDraft, text: model.draft.text }
  }
}

/** A change to what's being sent makes it another answer, so a try that failed no longer counts for it. */
export const redraft = ({ draft }: SessionCore, change: Partial<Draft>) => ({
  draft: { ...draft, ...change },
  again: null,
  error: null
})

/** Back to the beat at a place, by its id. The last one is now. */
export const wentTo = <Id>(ids: ReadonlyArray<Id>, index: number) => {
  const last = ids.length - 1
  const at = Math.max(0, Math.min(index, last))
  return { viewing: at === last ? null : (ids[at] ?? null), panel: null }
}

/** The draft as an answer. Nothing in it is `undefined`. */
export const contentOf = ({ choice, picked, span, sure, text }: Draft): AnswerContent => ({
  ...(picked === null ? {} : { pickedNodeId: NodeId.make(picked) }),
  ...(choice === null ? {} : { pickedChoice: choice }),
  ...(span === null ? {} : { selectedSpan: span }),
  ...(text.trim() === "" ? {} : { text: text.trim() }),
  ...(sure === "asking" || sure === "skipped" ? {} : { confidence: sure })
})

/** Confidence alone answers nothing. */
export const isAnswer = ({ choice, moves, picked, span, text }: Draft): boolean =>
  choice !== null || picked !== null || span !== null || moves.length > 0 || text.trim() !== ""

/** What was pressed on the stage, by name: a stretch of a passage, or a part. */
export const pointedAt = ({ picked, span }: Draft, on: OnStage): string | undefined => {
  if (span !== null) return span.startRef === span.endRef ? span.startRef : `${span.startRef} to ${span.endRef}`
  return picked === null ? undefined : nameOf(on, picked)
}

const isText: (text: string) => boolean = Schema.is(AnswerText)

/** Why the words can't go to the stage as they are, if anything is wrong with them. */
export const whyNotText = (text: string): string | undefined => {
  if (text === "" || isText(text)) return undefined
  return text.length > 600
    ? "That's more than 600 characters. Shorten it, then send it again."
    : "Links, HTML and hidden characters can't be sent. Take them out, then send it again."
}

/** Why an answer didn't arrive, from the status it came back with. `signIn` is what to do about being signed out. */
export const whyNotSent = (status: number, signIn = "Sign in again, then send it."): string => {
  switch (status) {
    case 401:
      return `You're signed out, so it didn't send. ${signIn}`
    case 403:
      return "This session has all the answers it can hold. Ask your agent to start another."
    case 409:
      return "This session ended before your answer arrived."
    default:
      return "It didn't send. Check your connection, then send it again."
  }
}

/** Words that never reached the stage stay, so the learner can send them again under the same id. */
export const notSent = (eventId: EventId, error: string) => ({ sending: false, again: eventId, error, reading: null })

/** What an answer that arrived leaves. If the tutor went on meanwhile, only what was written since is still to send. */
export const arrived = (
  model: SessionCore & { readonly beatId: string | null },
  { beatId, text }: { readonly beatId: BeatId; readonly text: string }
): Partial<Core> => {
  const { draft } = model
  const done = { sending: false, again: null }
  return beatId === model.beatId
    ? { ...done, draft: emptyDraft, answered: true, slow: false, panel: null }
    : { ...done, draft: draft.text.trim() === text ? { ...draft, text: "" } : draft }
}

const called = (doing: "steer" | "remove") =>
  Command.match({
    onSuccess: () => SessionMessage.CallArrived(),
    onFailure: () => SessionMessage.CallFailed({ doing })
  })

export const removeNode = (sessionId: SessionHandle, nodeId: NodeId) =>
  RemoveOwnNode.make({ sessionId, nodeId }).pipe(called("remove"))
export const steer = (sessionId: SessionHandle, signal: SteerSignal) =>
  SendSteer.make({ sessionId, signal }).pipe(called("steer"))

/** Takes the node an answer replaced off the map, once the answer is in on the beat it was for. */
export const removeReplaced = (
  { beatId: current, draft: { replaces } }: SessionCore & { readonly beatId: string | null },
  { beatId, sessionId }: { readonly beatId: BeatId; readonly sessionId: SessionHandle }
) => (replaces === null || beatId !== current ? [] : [removeNode(sessionId, replaces)])

/** The tutor's guess put right: an answer that picks the reading for the part it's about. */
export const changedReading = (model: SessionCore, on: OnStage | undefined, value: string) => {
  const guess = on?.source?.guess
  if (guess === undefined || model.sending) return undefined
  return { ...redraft(model, { picked: guess.under, choice: value }), reading: value }
}

const asks = { why: "Why is this here?", remove: "Please take this off.", other: "That's not what I meant." }

/** Any choice of a part's menu but its reason: what it changes, and the commands it runs. `about` is what words are of. */
export const pickedAction = (
  model: SessionCore,
  { ownNodes, source }: OnStage,
  { action, part }: { readonly action: typeof PartAction.Type; readonly part: string },
  about = part
) => {
  const own = ownNodes.find(({ nodeId }) => nodeId === part)
  const closed: Partial<Core> = { panel: null }
  if (own !== undefined && action === "remove") {
    return { change: closed, run: source === undefined ? [] : [removeNode(source.sessionId, own.nodeId)] }
  }
  // What the tutor put there only the tutor can take off, so this starts the words that ask for it.
  const ask = action === "why" || action === "remove" ? asks[action] : asks.other
  const { text } = model.draft
  const draft =
    own === undefined
      ? { text: text.trim() === "" ? ask : text, picked: about }
      : { text: own.text, picked: own.under, replaces: own.nodeId }
  return { change: { ...closed, ...redraft(model, draft) }, run: [] }
}

const callFailed = {
  steer: "The tutor didn't get that. Try again.",
  remove: "That's still on the map. Try again."
}

const passageState = ({ span }: Draft): PassageState =>
  span === null ? { _tag: "Selecting" } : { _tag: "Selected", ...span }

type Live = AsyncResult.AsyncResult<LiveCourse, unknown>
/** As much of an update's `$` as the shared changes use, whichever component it's from. */
interface Changing<M, T> {
  readonly model: M
  readonly queries: { readonly live: Live }
  readonly evolve: (change: Partial<Core> & { readonly viewing?: null }) => T
}

/**
 * What the messages every app has change, where the apps don't differ. `shownIn` is the app's own say in what's on the
 * stage. `same` is the app's own update that changes nothing, which also says what its updates give back. An app writes
 * after the spread what it does another way.
 */
export const sessionUpdates = <M extends SessionCore, T>(
  shownIn: (model: M, live: Live) => Shown | undefined,
  // oxlint-disable-next-line typescript/no-explicit-any -- the app's own `$` and messages, which aren't known here
  same: ($: any, message: any) => T
) => {
  const drafted =
    <Message>(change: (message: Message, draft: Draft) => Partial<Draft>) =>
    ($: Changing<M, T>, message: Message) =>
      $.evolve(redraft($.model, change(message, $.model.draft)))
  return {
    SaidWord: ($: Changing<M, T>) => $.evolve({ revealed: $.model.revealed + 1 }),
    TookLong: ($: Changing<M, T>) => $.evolve({ slow: true }),
    PressedPlay: ($: Changing<M, T>) => {
      const shown = shownIn($.model, $.queries.live)
      if (shown === undefined || shown.standing === "Replaying") return same($, undefined)
      return shown.revealed === undefined
        ? $.evolve({ revealed: 0, paused: false })
        : $.evolve({ paused: !$.model.paused })
    },
    Returned: ($: Changing<M, T>) => $.evolve({ viewing: null, panel: null }),
    PressedPart: drafted(({ part }: { readonly part: string | null }) => ({ picked: part })),
    PressedUnit: ($: Changing<M, T>, { ref }: { readonly ref: string }) => {
      const scene = shownIn($.model, $.queries.live)?.on.source?.scene
      if (scene?._tag !== "Passage") return same($, undefined)
      const next = pressUnit(passageState($.model.draft), ref, scene.units)
      const span =
        next._tag === "Selected" ? { startRef: NodeId.make(next.startRef), endRef: NodeId.make(next.endRef) } : null
      return $.evolve(redraft($.model, { span }))
    },
    PickedChoice: drafted(({ block, value }: { readonly block: string | null; readonly value: string }) => ({
      picked: block,
      choice: value
    })),
    PickedSure: drafted(({ sure }: Pick<Draft, "sure">) => ({ sure })),
    Typed: drafted(({ text }: Pick<Draft, "text">) => ({ text })),
    ClearedPick: drafted(() => ({ picked: null, choice: null, span: null, replaces: null })),
    CallArrived: ($: Changing<M, T>) => $.evolve({ notice: null }),
    CallFailed: ($: Changing<M, T>, { doing }: { readonly doing: "steer" | "remove" }) =>
      $.evolve({ notice: callFailed[doing] }),
    // A panel that closes as another opens says so after it, and that mustn't close the new one.
    Toggled: ($: Changing<M, T>, { open, panel }: { readonly open: boolean; readonly panel: Panel }) =>
      open ? $.evolve({ panel }) : Equal.equals($.model.panel, panel) ? $.evolve({ panel: null }) : same($, undefined),
    ToggledOutline: ($: Changing<M, T>, { open }: { readonly open: boolean }) => $.evolve({ outline: open })
  }
}

/** What the tutor is doing, for the tools that take a while. The rest go by without a word. */
export const toolWords = (name: string | null): string | undefined => {
  switch (name) {
    case "find_beats":
      return "Looking for a step that fits"
    case "search_corpus":
    case "get_passage":
      return "Reading the course's texts"
    case "guide_diagram":
    case "check_diagram":
    case "show_diagram":
    case "patch_diagram":
      return "Drawing"
    case "show_beat":
    case "update_stage":
      return "Setting the stage"
    case "record_answer":
      return "Looking at your answer"
    case "start_session":
      return "Starting the session"
    default:
      return undefined
  }
}

const minutesBetween = (from: DateTime.DateTime, to: DateTime.DateTime) =>
  Math.max(1, Math.round((DateTime.toEpochMillis(to) - DateTime.toEpochMillis(from)) / 60_000))

/** What the session came to, from what the screen saw of it and the course as it is now. */
export const summaryOf = (
  ran: {
    readonly skills: ReadonlyArray<SkillId>
    readonly checks: number
    readonly firstAt: DateTime.DateTime | null
    readonly lastAt: DateTime.DateTime | null
    /** The levels when the screen first saw the session. */
    readonly before: Levels
  },
  course: CourseView
): SessionSummaryContent => {
  const covered = course.skills.filter(({ skillId }) => ran.skills.includes(skillId))
  return {
    covered: covered.map(({ name }) => name),
    struggled: covered.filter(({ misconceptions }) => misconceptions.length > 0).map(({ name }) => name),
    next: course.nextSkill === null ? undefined : `Next time starts with ${course.nextSkill.name}.`,
    reviews: covered.flatMap(({ dueAt, name }) => (dueAt === null ? [] : [{ skill: name, at: dueAt }])),
    levels: course.skills.flatMap(({ level, name, skillId }) => {
      const from = ran.before[skillId]
      return from === undefined || from === level ? [] : [{ skill: name, from, to: level }]
    }),
    checks: ran.checks,
    minutes: ran.firstAt === null || ran.lastAt === null ? 0 : minutesBetween(ran.firstAt, ran.lastAt)
  }
}
