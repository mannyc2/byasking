import { Effect, Layer, Schema } from "effect"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import { defineContract, modelText } from "@tutor/capability"
import { CourseId, EventId, SessionHandle } from "@tutor/domain"
import {
  AnswerText,
  BeatDraft,
  BeatId,
  BeatNotCurrent,
  BeatRejected,
  NodeId,
  OwnNode,
  StageBeat,
  StageFull,
  StageMark,
  StageSteer,
  UnknownBeat,
  UnknownNode
} from "@tutor/domain/beat"
import { Declared } from "../declared.ts"
import {
  AnswerSubmitted,
  CourseStage,
  InSession,
  LatestAnswer,
  RemoveOwnNode,
  StageStore,
  SteerSession,
  SubmitAnswer
} from "../ports/StageStore.ts"
import { WebApp } from "../ports/WebApp.ts"
import { DATA_NOTE } from "../views.ts"

/** The MCP App that shows a beat in the chat, for clients that draw one. */
export const STAGE_APP_URI = "ui://tutor/session"

/** The page where a course's stage is, on our own site. */
export const stagePath = (courseId: CourseId): `/${string}` => `/session/${encodeURIComponent(courseId)}`

/** The stage's own failures, with the HTTP status each answers as. */
export const StageDeclared = {
  BeatRejected: BeatRejected.pipe(HttpApiSchema.status(422)),
  UnknownBeat: UnknownBeat.pipe(HttpApiSchema.status(404)),
  UnknownNode: UnknownNode.pipe(HttpApiSchema.status(404)),
  BeatNotCurrent: BeatNotCurrent.pipe(HttpApiSchema.status(409)),
  StageFull: StageFull.pipe(HttpApiSchema.status(403))
} as const

export const ShowBeat = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  ...BeatDraft.fields,
  citations: Schema.optionalKey(BeatDraft.fields.citations)
})
export type ShowBeat = typeof ShowBeat.Type

export const UpdateStage = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  beatId: BeatId,
  signals: Schema.optionalKey(Schema.Array(StageMark).check(Schema.isMaxLength(60))).annotateKey({
    description: "Marks to put on parts of the scene. A null signal takes one away"
  }),
  focus: Schema.optionalKey(Schema.NullOr(StageMark.fields.part)).annotateKey({
    description: "The one part to look at now, or null for none"
  }),
  ownNodes: Schema.optionalKey(
    Schema.Array(Schema.Struct({ under: NodeId, text: AnswerText })).check(Schema.isMaxLength(8))
  ).annotateKey({ description: "What the learner said, in their words, to keep on the map under a part" })
})
export type UpdateStage = typeof UpdateStage.Type

/** An update as it went through: the beat as it stands, and what was added for the learner. */
export const StageUpdated = Schema.Struct({ beat: StageBeat, added: Schema.Array(OwnNode) })
export type StageUpdated = typeof StageUpdated.Type

/** A beat as the tutor hears of it, and as the MCP App shows it. */
export const BeatShown = Schema.Struct({
  beatId: BeatId,
  courseId: CourseId,
  sessionId: SessionHandle,
  seq: Schema.Int,
  title: Schema.String,
  /** What the tutor says with it, a sentence each. */
  captions: Schema.Array(Schema.String),
  /** The question it asks, if it asks one. */
  question: Schema.NullOr(Schema.String),
  /** The page where the learner sees it and answers. */
  url: Schema.String
})
export type BeatShown = typeof BeatShown.Type

export const showBeat = defineContract("show_beat", {
  description:
    "Put one beat on the learner's stage: what you say (captions), one scene, and at most one question (ask). A beat " +
    "can't hold HTML or links. Give each part you add (madeBy: tutor) a why. Pass the eventId again only to retry. " +
    `The learner answers on their session page; read it with read_answer. ${DATA_NOTE}`,
  scope: "tutor:write",
  input: ShowBeat,
  output: BeatShown,
  errors: [
    Declared.SessionClosed,
    Declared.UnknownSkill,
    Declared.IdempotencyConflict,
    StageDeclared.BeatRejected,
    StageDeclared.StageFull
  ],
  annotations: { title: "Show a beat", readOnly: false, destructive: false, idempotent: true },
  dependencies: [StageStore],
  http: { method: "POST", path: "/api/sessions/:sessionId/beats" },
  mcp: {
    exposed: true,
    meta: { ui: { resourceUri: STAGE_APP_URI, visibility: ["model"] } },
    toModelOutput: ({ beatId, question, seq, url }) =>
      modelText(
        `Beat ${seq} is up as ${beatId}, at ${url}. ` +
          (question === null ? "It asks nothing." : "Wait for the learner, then call read_answer.")
      )
  }
})

export const updateStage = defineContract("update_stage", {
  description:
    "Change the beat that's on the stage now: mark parts of it, point at one (focus), or keep something the learner " +
    "said on their map as their own. The scene itself stays; call show_beat for another. " +
    DATA_NOTE,
  scope: "tutor:write",
  input: UpdateStage,
  output: StageUpdated,
  errors: [
    Declared.SessionClosed,
    StageDeclared.UnknownBeat,
    StageDeclared.UnknownNode,
    StageDeclared.BeatNotCurrent,
    StageDeclared.StageFull
  ],
  annotations: { title: "Update the stage", readOnly: false, destructive: false, idempotent: true },
  dependencies: [StageStore],
  http: { method: "PATCH", path: "/api/sessions/:sessionId/beats/:beatId" },
  mcp: {
    exposed: true,
    toModelOutput: ({ added, beat }) =>
      modelText(
        [`Beat ${beat.seq} is updated.`, ...added.map(({ nodeId, under }) => `Kept ${nodeId} under ${under}.`)].join(
          " "
        )
      )
  }
})

/** For the learner's own page, so it is no MCP tool. */
export const submitAnswer = defineContract("submit_answer", {
  description: "Submit the learner's answer to a beat: what they picked, the stretch they selected, or their words.",
  scope: "tutor:write",
  input: SubmitAnswer,
  output: AnswerSubmitted,
  errors: [
    Declared.SessionClosed,
    Declared.IdempotencyConflict,
    StageDeclared.UnknownBeat,
    StageDeclared.UnknownNode,
    StageDeclared.BeatRejected,
    StageDeclared.StageFull
  ],
  annotations: { title: "Submit an answer", readOnly: false, destructive: false, idempotent: true },
  dependencies: [StageStore],
  http: { method: "POST", path: "/api/sessions/:sessionId/answers" }
})

// The rest of what a page does with its stage. Each names the session the page is showing, so a press can't land in one
// that has opened since.

/** For the learner's own page, so it is no MCP tool. */
export const getStage = defineContract("get_stage", {
  description:
    "A course's stage as its page draws it: the open session's beats, the learner's own nodes, and the answer the " +
    "tutor hasn't moved on from.",
  scope: "tutor:read",
  input: Schema.Struct({ courseId: CourseId }),
  output: CourseStage,
  errors: [],
  annotations: { title: "Read the stage", readOnly: true, idempotent: true },
  dependencies: [StageStore],
  http: { method: "GET", path: "/api/courses/:courseId/stage" }
})

/** For the learner's own page, so it is no MCP tool. */
export const steerSession = defineContract("steer_session", {
  description: "Ask the lesson to go harder, easier, or to just say it.",
  scope: "tutor:write",
  input: SteerSession,
  output: StageSteer,
  errors: [Declared.SessionClosed],
  annotations: { title: "Steer the lesson", readOnly: false, destructive: false, idempotent: false },
  dependencies: [StageStore],
  http: { method: "POST", path: "/api/sessions/:sessionId/steer" }
})

/** For the learner's own page, so it is no MCP tool. */
export const removeOwnNode = defineContract("remove_own_node", {
  description: "Take one of the learner's own nodes off the map. Answers with what went.",
  scope: "tutor:write",
  input: RemoveOwnNode,
  output: OwnNode,
  errors: [Declared.SessionClosed, StageDeclared.UnknownNode],
  annotations: { title: "Remove an own node", readOnly: false, destructive: true, idempotent: false },
  dependencies: [StageStore],
  http: { method: "DELETE", path: "/api/sessions/:sessionId/own-nodes/:nodeId" }
})

/** What the learner did, for a model: ids bare, and their words quoted so they can't pass for ours. */
const answerWords = ({ answer, answered, beatId, steer }: LatestAnswer): string => {
  const steered = steer === null ? "" : ` They asked for: ${steer.signal}.`
  if (beatId === null) return `Nothing is on the stage yet.${steered}`
  if (answer === null || !answered) return `No answer to ${beatId} yet.${steered}`
  const { confidence, pickedChoice, pickedNodeId, selectedSpan, text } = answer
  const parts = [
    ...(pickedNodeId === undefined ? [] : [`picked ${pickedNodeId}`]),
    ...(pickedChoice === undefined ? [] : [`chose ${pickedChoice}`]),
    ...(selectedSpan === undefined ? [] : [`selected ${selectedSpan.startRef} to ${selectedSpan.endRef}`]),
    ...(text === undefined ? [] : [`wrote ${JSON.stringify(text)}`]),
    ...(confidence === undefined ? [] : [`${confidence} confidence`])
  ]
  return `The learner answered ${beatId}: ${parts.join("; ")}.${steered}`
}

export const readAnswer = defineContract("read_answer", {
  description:
    "Read the learner's last answer on the stage, and which way they asked to steer. It answers at once, with answered " +
    `false while they're still thinking, so give them time between calls. ${DATA_NOTE}`,
  scope: "tutor:read",
  input: InSession,
  output: LatestAnswer,
  errors: [Declared.SessionClosed],
  annotations: { title: "Read the answer", readOnly: true, idempotent: true },
  dependencies: [StageStore],
  http: { method: "GET", path: "/api/sessions/:sessionId/answers/latest" },
  mcp: { exposed: true, toModelOutput: (latest) => modelText(answerWords(latest)) }
})

/** For a page that replays a session, so it is no MCP tool. */
export const listBeats = defineContract("list_beats", {
  description: `List a session's beats in the order they were shown. ${DATA_NOTE}`,
  scope: "tutor:read",
  input: InSession,
  output: Schema.Struct({ beats: Schema.Array(StageBeat) }),
  errors: [],
  annotations: { title: "List a session's beats", readOnly: true, idempotent: true },
  dependencies: [StageStore],
  http: { method: "GET", path: "/api/sessions/:sessionId/beats" }
})

/** The stage's MCP tools, in the order tools/list shows them. */
export const stageToolContracts = [showBeat, updateStage, readAnswer] as const

/** The stage's endpoints, by the API group each belongs to. */
export const stageHttpContracts = {
  read: [readAnswer, listBeats, getStage],
  write: [showBeat, updateStage, submitAnswer, steerSession, removeOwnNode]
} as const

/** The stage's capabilities, over `StageStore`. */
export const StageCapabilities = Layer.mergeAll(
  showBeat.layer(
    Effect.map(
      WebApp,
      (web) => (input) =>
        StageStore.use((stage) => stage.showBeat(input)).pipe(
          Effect.map(({ ask, beatId, captions, courseId, seq, sessionId, title }) => ({
            beatId,
            courseId,
            sessionId,
            seq,
            title,
            captions: captions.map(({ text }) => text),
            question: ask?.says.text ?? null,
            url: web.url(stagePath(courseId))
          }))
        )
    )
  ),
  updateStage.layer((input) => StageStore.use((stage) => stage.updateStage(input))),
  submitAnswer.layer((input) => StageStore.use((stage) => stage.submitAnswer(input))),
  steerSession.layer((input) => StageStore.use((stage) => stage.steerSession(input))),
  removeOwnNode.layer((input) => StageStore.use((stage) => stage.removeOwnNode(input))),
  getStage.layer((input) => StageStore.use((stage) => stage.courseStage(input))),
  readAnswer.layer((input) => StageStore.use((stage) => stage.readAnswer(input))),
  listBeats.layer((input) => StageStore.use((stage) => stage.listBeats(input)).pipe(Effect.map((beats) => ({ beats }))))
)
