/**
 * Everything we hold about a learner, in one file they can keep. The same data always makes the same archive, so its
 * digest says whether two are the same or one was changed. Secrets are kept out three times over: nothing here reads
 * the store that has them, every section is encoded by a schema with no field for one, and whatever is left that looks
 * like a key is taken out of the text.
 */
import { Context, DateTime, Effect, Layer, Option, Schema, Struct } from "effect"
import { Digest } from "effect/crypto"
import { CourseView, LearnerStore } from "@tutor/core"
import { LearnerPreferences, SettingsStore } from "@tutor/core/capabilities/settings"
import { DiagramStore, StoredDiagram } from "@tutor/core/ports/DiagramStore"
import { StageStore } from "@tutor/core/ports/StageStore"
import { CourseId, EventRecord, LearnerId, Level, MisconceptionCode, type SessionHandle, SkillId } from "@tutor/domain"
import { LearnerAnswer, OwnNode, StageBeat } from "@tutor/domain/beat"
import { AgeAttestation } from "./ageGate.ts"
import { canonicalJson, isList } from "./canonicalJson.ts"
import { BillingRepo } from "./db/repo.ts"
import { type ByoKey, SpendGovernance } from "./governance.ts"
import { MonthlyUsage, PlanSummary } from "./schema.ts"

export const EXPORT_SCHEMA_VERSION = "tutor-export-v3"
export const EXPORT_FILENAME = "socratic-tutor-export.json"

/** Where a skill stands, on its own, for a reader who wants levels without walking every course. */
const SkillState = Schema.Struct({
  courseId: CourseId,
  skillId: SkillId,
  level: Level,
  dueAt: Schema.NullOr(Schema.DateTimeUtcFromString),
  misconceptions: Schema.Array(MisconceptionCode)
})

/** A course without who is teaching it now and what comes next: those change with the hour, not with the record. */
const ExportCourse = CourseView.mapFields(Struct.omit(["activeAgent", "nextSkill"]))

export const ExportSections = Schema.Struct({
  learnerId: LearnerId,
  /** Every recorded event, oldest first. The rest of the learning record is worked out from these. */
  events: Schema.Array(EventRecord),
  courses: Schema.Array(ExportCourse),
  skillStates: Schema.Array(SkillState),
  preferences: LearnerPreferences,
  stage: Schema.Struct({
    beats: Schema.Array(StageBeat),
    answers: Schema.Array(LearnerAnswer),
    ownNodes: Schema.Array(OwnNode)
  }),
  diagrams: Schema.Array(StoredDiagram),
  billing: Schema.Struct({
    plan: PlanSummary,
    thisMonth: MonthlyUsage,
    ageAttestation: Schema.NullOr(AgeAttestation)
  })
})
export type ExportSections = typeof ExportSections.Type

export const ExportBundle = Schema.Struct({
  schemaVersion: Schema.Literal(EXPORT_SCHEMA_VERSION),
  exportedAt: Schema.String,
  /** The SHA-256 of `sections` as JSON with sorted keys and no spaces. The time isn't in it, so equal data agrees. */
  sha256: Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/u)),
  /** What we know of that isn't in here, said plainly. */
  notIncluded: Schema.Array(Schema.String),
  sections: Schema.Json
})
export type ExportBundle = typeof ExportBundle.Type

const NOT_INCLUDED: ReadonlyArray<string> = [
  "Your model key and your agents' tokens: they are secrets, and an export is easy to share by accident.",
  "Earlier answers on the stage: only the last answer of each open session is kept in a form we can export. What your answers were graded as is in the events."
]

/** Every key we or our providers hand out starts in one of these ways. */
const SECRET = /(?:sk-ant-|sk_live_|sk_test_|rk_live_|rk_test_|whsec_)[A-Za-z0-9_-]{8,}/gu
const REMOVED = "[key removed]"

/** The same data with anything shaped like a key taken out, such as one a learner pasted into an answer. */
export const withoutSecrets = (value: Schema.Json): Schema.Json => {
  if (typeof value === "string") return value.replace(SECRET, REMOVED)
  if (value === null || typeof value !== "object") return value
  if (isList(value)) return value.map(withoutSecrets)
  return Object.fromEntries(Object.entries(value).map(([key, held]) => [key, withoutSecrets(held)]))
}

const encodeSections = Schema.encodeEffect(Schema.toCodecJson(ExportSections))
const decodeBundle = Schema.decodeUnknownEffect(Schema.fromJsonString(ExportBundle))
const utf8 = new TextEncoder()
const digestOf = (sections: Schema.Json) =>
  Digest.Digest.use((digest) => digest.digestHex(Digest.sha256, utf8.encode(canonicalJson(sections))))

/** The archive of some sections, as the text to download. */
export const bundleSections = Effect.fn("ExportBundler.bundle")(function* (
  data: ExportSections,
  exportedAt: DateTime.Utc
) {
  const sections = withoutSecrets(yield* Effect.orDie(encodeSections(data)))
  const bundle: ExportBundle = {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: DateTime.formatIso(exportedAt),
    sha256: yield* digestOf(sections),
    notIncluded: NOT_INCLUDED,
    sections
  }
  return { bundle, text: canonicalJson({ ...bundle }) }
})

/** Whether an archive is whole: it reads as one, and its sections still have the digest they were given. */
export const verifyExport = Effect.fn("ExportBundler.verify")(function* (text: string) {
  const bundle = yield* Effect.option(decodeBundle(text))
  return Option.isSome(bundle) && bundle.value.sha256 === (yield* digestOf(bundle.value.sections))
})

/** Every event, a page at a time, as the store hands them out. */
const allEvents = Effect.gen(function* () {
  const store = yield* LearnerStore
  const events: Array<EventRecord> = []
  let afterSeq: number | null = 0
  while (afterSeq !== null) {
    const page: { readonly events: ReadonlyArray<EventRecord>; readonly nextAfterSeq: number | null } =
      yield* store.exportMyData({ afterSeq, limit: 500 })
    events.push(...page.events)
    afterSeq = page.nextAfterSeq
  }
  return events
})

const eachOf = { concurrency: 4 } as const

/** What the stage holds for a learner's sessions and courses. */
const stageOf = Effect.fnUntraced(function* (
  sessions: ReadonlyArray<SessionHandle>,
  courses: ReadonlyArray<CourseView>
) {
  const stage = yield* StageStore
  const beats = yield* Effect.forEach(sessions, (sessionId) => stage.listBeats({ sessionId }), eachOf)
  const answers = yield* Effect.forEach(
    sessions,
    // A closed session no longer answers, which is why only open ones have one here.
    (sessionId) =>
      Effect.map(
        Effect.option(stage.readAnswer({ sessionId })),
        Option.flatMapNullishOr((r) => r.answer)
      ),
    eachOf
  )
  const ownNodes = yield* Effect.forEach(courses, ({ courseId }) => stage.listOwnNodes({ courseId }), eachOf)
  return { beats: beats.flat(), answers: answers.flatMap(Option.toArray), ownNodes: ownNodes.flat() }
})

/** Reads everything about the learner in context, and makes the archive of it. */
export class ExportBundler extends Context.Service<
  ExportBundler,
  {
    readonly export: (
      learnerId: LearnerId,
      key: ByoKey
    ) => Effect.Effect<
      { readonly bundle: ExportBundle; readonly text: string },
      never,
      LearnerStore | StageStore | DiagramStore | SettingsStore
    >
  }
>()("@tutor/billing/exportBundle/ExportBundler") {
  static readonly layer = Layer.effect(
    ExportBundler,
    Effect.gen(function* () {
      const digest = yield* Digest.Digest
      const governance = yield* SpendGovernance
      const repo = yield* BillingRepo

      const exportAll = Effect.fn("ExportBundler.export")(
        function* (learnerId: LearnerId, key: ByoKey) {
          const store = yield* LearnerStore
          const diagrams = yield* DiagramStore
          const events = yield* allEvents
          const listed = yield* store.listCourses
          // One deleted between the list and the read is simply gone.
          const read = yield* Effect.forEach(
            listed.courses,
            ({ courseId }) => Effect.option(store.getCourse({ courseId })),
            eachOf
          )
          const courses = read.flatMap(Option.toArray)
          const sessions = [
            ...new Set(events.flatMap(({ event }) => (event._tag === "SessionStarted" ? [event.session] : [])))
          ]
          const sections: ExportSections = {
            learnerId,
            events,
            courses: courses.map(Struct.omit(["activeAgent", "nextSkill"])),
            skillStates: courses.flatMap(({ courseId, skills }) =>
              skills.map(({ dueAt, level, misconceptions, skillId }) => ({
                courseId,
                skillId,
                level,
                dueAt,
                misconceptions
              }))
            ),
            preferences: yield* SettingsStore.use((settings) => settings.get),
            stage: yield* stageOf(sessions, courses),
            diagrams: (yield* Effect.forEach(
              courses,
              ({ courseId }) => diagrams.listForCourse(courseId),
              eachOf
            )).flat(),
            billing: {
              plan: yield* governance.plan(learnerId, key),
              thisMonth: yield* governance.usage(learnerId, key),
              ageAttestation: Option.getOrNull(yield* repo.attestationOf(learnerId))
            }
          }
          return yield* bundleSections(sections, yield* DateTime.now)
        },
        Effect.provideService(Digest.Digest, digest)
      )

      return ExportBundler.of({ export: exportAll })
    })
  )
}
