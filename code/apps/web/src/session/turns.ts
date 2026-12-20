/** What happens in a lesson with our own tutor changes: a turn starts, comes in, ends, and is sent again. */
import { AsyncResult } from "effect/reactivity"
import { Command } from "effect/ui"
import { MAX_MESSAGE, RunTurn } from "./agentStream.ts"
import { wordsIn } from "./beats.ts"
import { emptyDraft, SessionDefinition, SessionMessage as Message, type SessionModel } from "./definition.ts"
import { ended, isRunning, told, withStored } from "./hosted.ts"
import type { LiveCourse } from "./SessionLive.ts"

/** Every word of what's on the stage is out. */
export const ALL_OUT = Number.MAX_SAFE_INTEGER

/** What a turn says of itself when the learner only wants to begin. */
const OPENER = "Teach me the next step of this course."

/** News is said in full until the next beat, in a line for that one, and then it's old. */
export const aged = (news: SessionModel["news"]): SessionModel["news"] =>
  news === null || news.settled ? null : { ...news, settled: true }

/** A stage nothing has been done on yet: what was pressed, opened or asked belonged to the one before. */
export const untouched = {
  paused: false,
  again: null,
  error: null,
  notice: null,
  answered: false,
  slow: false,
  reading: null,
  panel: null,
  outline: false,
  exploring: false
} satisfies Partial<SessionModel>

/** Says something to our tutor. `typed` is what the learner wrote of it, which goes back to them if it never arrives. */
export const begin = (said: string, typed: string) =>
  SessionDefinition.update(($) => {
    const { hosted, news, now } = $.model
    const { live } = $.queries
    if (isRunning(hosted) || !AsyncResult.isSuccess(live)) return $.model
    if (said.length > MAX_MESSAGE) {
      return $.evolve({ error: `That's more than ${MAX_MESSAGE} characters. Shorten it, then send it again.` })
    }
    const { beats, sessionId } = live.value.stage
    const turn = {
      said,
      typed,
      at: now,
      before: beats.at(-1)?.beatId ?? null,
      words: "",
      tool: null,
      picture: null,
      showed: false,
      end: null
    }
    return $.evolve({
      ...untouched,
      news: aged(news),
      hosted: { ...hosted, turns: [...hosted.turns, turn], viewing: null, away: null },
      draft: emptyDraft,
      sending: false,
      revealed: ALL_OUT
    }).run(
      RunTurn.make({ courseId: $.props.courseId, sessionId, message: said }).pipe(
        Command.match({
          onSuccess: (event) => Message.TurnTold({ event }),
          onFailure: ({ status }) => Message.TurnLost({ status })
        })
      )
    )
  })

/**
 * The lesson once the live stage was read again. A beat the tutor showed goes on from the words already said, as soon
 * as both the beat and the end of the turn are here.
 */
export const withStage = (model: SessionModel, { stage }: LiveCourse): Partial<SessionModel> => {
  const hosted = withStored(model.hosted, stage)
  const [before, after] = [model.hosted.turns.at(-1), hosted.turns.at(-1)]
  if (after === undefined || after.end === null || after.picture?._tag !== "Stored") return { hosted }
  const isNew = before?.picture?._tag !== "Stored" || before.picture.beatId !== after.picture.beatId
  return isNew ? { hosted, revealed: wordsIn(after.words), paused: false } : { hosted }
}

export const startedLesson = SessionDefinition.update("StartedLesson", ($) => $.combine(begin(OPENER, "")))

export const turnTold = SessionDefinition.update("TurnTold", ($, { event }) => {
  const { live } = $.queries
  const { model } = $
  const hosted = told(model.hosted, event)
  const next = { ...model, hosted, slow: false }
  if (!AsyncResult.isSuccess(live) || (event._tag !== "ToolResult" && event._tag !== "Done")) {
    return $.evolve({ hosted, slow: false })
  }
  const staged = withStage(next, live.value)
  const last = hosted.turns.at(-1)
  // The beat may have come first. Then the end of the turn is what it waited for.
  const revealed = event._tag === "Done" && last?.picture?._tag === "Stored" ? wordsIn(last.words) : undefined
  return $.evolve({ hosted, slow: false, ...staged, ...(revealed === undefined ? {} : { revealed }) })
})

/** A turn that never reached the tutor isn't part of the lesson. One that broke off is, and can be sent again. */
export const turnLost = SessionDefinition.update("TurnLost", ($, { status }) => {
  const { draft, hosted } = $.model
  const missing = status === 404 || status === 501
  if (!missing && status !== 401) return $.evolve({ hosted: ended(hosted, { _tag: "Lost" }), slow: false })
  const typed = hosted.turns.at(-1)?.typed ?? ""
  return $.evolve({
    hosted: { ...hosted, turns: hosted.turns.slice(0, -1), away: missing ? "unavailable" : "signed-out" },
    draft: draft.text.trim() === "" ? { ...draft, text: typed } : draft,
    slow: false
  })
})

export const stoppedTurn = SessionDefinition.update("StoppedTurn", ($) =>
  isRunning($.model.hosted)
    ? $.evolve({ hosted: ended($.model.hosted, { _tag: "Stopped" }), slow: false }).run(Command.interrupt(RunTurn))
    : $.model
)

export const sentAgain = SessionDefinition.update("SentAgain", ($) => {
  const { hosted } = $.model
  const last = hosted.turns.at(-1)
  if (last === undefined || last.end === null) return $.model
  const { said, typed } = last
  return $.combine(
    ($$) => $$.evolve({ hosted: { ...hosted, turns: hosted.turns.slice(0, -1), viewing: null } }),
    begin(said, typed)
  )
})

export const closedSpend = SessionDefinition.update("ClosedSpend", ($) => {
  const { hosted } = $.model
  return hosted.spend === null ? $.model : $.evolve({ hosted: { ...hosted, spend: { ...hosted.spend, closed: true } } })
})

/**
 * The other teacher's stage. Words the learner was writing go along, and a turn that's running goes on behind it. An
 * agent's beat that came meanwhile is said from its start.
 */
export const pickedTeacher = SessionDefinition.update("PickedTeacher", ($, { teacher }) => {
  const { model } = $
  if (teacher === model.teacher) return model
  const { live } = $.queries
  const stage = AsyncResult.isSuccess(live) ? live.value.stage : undefined
  const latest = stage?.beats.at(-1)?.beatId ?? null
  const heard = teacher === "here" || latest === model.beatId || stage?.pendingAnswer?.beatId === latest
  return $.evolve({
    ...untouched,
    teacher,
    draft: { ...emptyDraft, text: model.draft.text },
    revealed: heard ? ALL_OUT : 0,
    ...(teacher === "watch" ? { beatId: latest, viewing: null } : {})
  })
})
