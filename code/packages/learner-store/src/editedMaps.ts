import { HashMap } from "effect"
import { type EventRecord, type LearnerProjection, SkillKey, type TutorEvent } from "@tutor/domain"

type Enrolled = Extract<TutorEvent, { readonly _tag: "Enrolled" }>

/**
 * The map each edited course has now. A course is enrolled once; every enrolment after that is an edit, and the last
 * one's map is the course's: its names and prerequisites replace what the first enrolment seeded, and a skill it
 * dropped (one that was split) goes. A course never edited stays exactly as the fold left it.
 */
export const withEditedMaps = (
  projection: LearnerProjection,
  records: ReadonlyArray<EventRecord>
): LearnerProjection => {
  const enrolments = records.reduce((byCourse, { event, seq }) => {
    if (event._tag !== "Enrolled") return byCourse
    const before = byCourse.get(event.courseId)
    const latest = before === undefined || seq > before.seq ? { event, seq } : before
    return byCourse.set(event.courseId, { ...latest, count: (before?.count ?? 0) + 1 })
  }, new Map<string, { readonly event: Enrolled; readonly seq: number; readonly count: number }>())
  const edited = [...enrolments.values()].flatMap(({ count, event }) => (count > 1 ? [event] : []))
  const skills = edited.reduce((acc, { courseId, skills: seeds }) => {
    const kept = new Set<string>(seeds.map((seed) => seed.id))
    const pruned = HashMap.filter(acc, (skill) => skill.courseId !== courseId || kept.has(skill.skillId))
    return seeds.reduce(
      (map, seed) =>
        HashMap.modify(map, new SkillKey({ courseId, skillId: seed.id }), (skill) => ({
          ...skill,
          name: seed.name,
          prerequisites: seed.prerequisites
        })),
      pruned
    )
  }, projection.skills)
  return edited.length === 0 ? projection : { ...projection, skills }
}
