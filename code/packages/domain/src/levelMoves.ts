import { type DateTime, HashMap, Option, Schema } from "effect"
import { Level } from "./check.ts"
import { type EventRecord, LevelChangeReason } from "./events.ts"
import { type CourseId, type SkillId, SkillKey } from "./ids.ts"
import { emptyProjection, findSkill, foldOf, type LearnerProjection, seedSkill } from "./projection.ts"

/** Why a level moved: what its change says, or that the skill's own checks called for it, which no event records. */
export const LevelMoveReason = Schema.Literals([...LevelChangeReason.literals, "missed_checks"])

export interface LevelMove {
  readonly at: DateTime.Utc
  readonly from: Level
  readonly to: Level
  readonly reason: typeof LevelMoveReason.Type
}

/** Every move of one skill's level, oldest first, from the events about that skill. */
export const levelMoves = (
  records: ReadonlyArray<EventRecord>,
  { courseId, skillId }: { readonly courseId: CourseId; readonly skillId: SkillId },
  defaultTimeZone: string
): ReadonlyArray<LevelMove> => {
  const levelIn = (state: LearnerProjection) =>
    Option.match(findSkill(state, courseId, skillId), { onNone: () => Level.make(0), onSome: ({ level }) => level })
  // Review dates don't move a level, so this fold leaves the card alone.
  const { ordered, step } = foldOf(records, { schedule: (card) => card, defaultTimeZone })
  // The enrolment isn't about one skill, so its events start from the skill as a new course has it.
  const seed = seedSkill(courseId, { id: skillId, name: "", prerequisites: [] }, 0)
  const start = { ...emptyProjection, skills: HashMap.make([new SkillKey({ courseId, skillId }), seed] as const) }
  const moves: Array<LevelMove> = []
  ordered.reduce((before, record) => {
    const after = step(before, record)
    const [from, to] = [levelIn(before), levelIn(after)]
    const { event, occurredAt: at } = record
    if (from !== to)
      moves.push({ at, from, to, reason: event._tag === "LevelChanged" ? event.reason : "missed_checks" })
    return after
  }, start)
  return moves
}
