import { Match, Schema } from "effect"
import { CheckKind, Confidence, Grader, HintCount, Level, Outcome } from "./check.ts"
import { type EventRecord, LevelChangeReason, type TutorEvent } from "./events.ts"
import { EventId } from "./ids.ts"
import { MisconceptionCode } from "./text.ts"

/** A keyed hash of the learner's id: it groups one learner's facts, and nobody can walk it back. */
export const CohortId = Schema.String.pipe(Schema.brand("CohortId"))
export type CohortId = typeof CohortId.Type

/** On every fact. `seq` tells apart events written under one eventId, so a sink can drop repeats. */
const source = {
  cohortId: CohortId,
  eventId: EventId,
  seq: Schema.Int,
  occurredAt: Schema.DateTimeUtcFromMillis
}
type Source = Schema.Struct.Type<typeof source>

/**
 * What leaves a learner's store for analytics: one fact per event, of codes, counts and levels under a pseudonym.
 * Course ids, skill ids, names and plans stay behind: learners and agents write those, and any could name someone.
 */
export const AnalyticsFact = Schema.TaggedUnion({
  Enrolled: { ...source, skillCount: Schema.Int },
  SessionStarted: source,
  SessionEnded: { ...source, planned: Schema.Boolean },
  CheckRecorded: {
    ...source,
    kind: CheckKind,
    outcome: Outcome,
    prompted: Schema.Boolean,
    hintCount: HintCount,
    confidence: Schema.NullOr(Confidence),
    targetLevel: Level,
    misconceptions: Schema.Array(MisconceptionCode),
    resolvedMisconceptions: Schema.Array(MisconceptionCode),
    grader: Schema.Literals(["Agent", "Decision", "Import"]),
    answeredOnBoard: Schema.Boolean
  },
  CheckVoided: source,
  LevelChanged: { ...source, from: Level, to: Level, reason: LevelChangeReason },
  DiagramShown: source,
  DiagramPatched: source,
  BoardActionRecorded: { ...source, picked: Schema.Int }
})
export type AnalyticsFact = typeof AnalyticsFact.Type

const factFrom = (from: Source) =>
  Match.type<TutorEvent>().pipe(
    Match.withReturnType<AnalyticsFact>(),
    Match.tagsExhaustive({
      Enrolled: (e) => ({ _tag: "Enrolled", ...from, skillCount: e.skills.length }),
      SessionStarted: () => ({ _tag: "SessionStarted", ...from }),
      SessionEnded: (e) => ({ _tag: "SessionEnded", ...from, planned: e.focusNext !== null || e.nextStep !== null }),
      CheckRecorded: (e) => ({
        _tag: "CheckRecorded",
        ...from,
        kind: e.kind,
        outcome: e.outcome,
        prompted: e.prompted,
        hintCount: e.hintCount,
        confidence: e.confidence,
        targetLevel: e.targetLevel,
        misconceptions: e.misconceptions,
        resolvedMisconceptions: e.resolvedMisconceptions,
        grader: e.grader._tag,
        answeredOnBoard: e.answerRef !== null
      }),
      CheckVoided: () => ({ _tag: "CheckVoided", ...from }),
      LevelChanged: (e) => ({ _tag: "LevelChanged", ...from, from: e.from, to: e.to, reason: e.reason }),
      DiagramShown: () => ({ _tag: "DiagramShown", ...from }),
      DiagramPatched: () => ({ _tag: "DiagramPatched", ...from }),
      BoardActionRecorded: (e) => ({ _tag: "BoardActionRecorded", ...from, picked: e.picked.length })
    })
  )

/** The one fact an event gives analytics. */
export const toAnalyticsFact = (record: EventRecord, cohortId: CohortId): AnalyticsFact =>
  factFrom({ cohortId, eventId: record.eventId, seq: record.seq, occurredAt: record.occurredAt })(record.event)
