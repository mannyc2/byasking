import type { SkillId } from "@tutor/domain"

/** What the reuse engine did for one request: served a saved beat at no cost, or sent the request on to a writer. */
export interface ServeOutcome {
  readonly courseId: string
  readonly skillId: SkillId
  readonly kind: string | null
  readonly reused: boolean
}

export interface SkillReuse {
  readonly skillId: SkillId
  readonly requests: number
  readonly reused: number
  /** Between 0 and 1. */
  readonly rate: number
  /** Whether at least one saved beat exists for it, so the next request can be free. */
  readonly covered: boolean
}

export interface ReuseRateReport {
  readonly requests: number
  readonly reused: number
  readonly written: number
  readonly rate: number
  /** Skills with a saved beat, out of those asked about or named. */
  readonly coverage: number
  /** What the reused beats would have cost a model to write, at {@link TOKENS_PER_BEAT} each. */
  readonly tokensSaved: number
  /** The skills, the ones that most need a saved beat first: most requests sent to a writer, then the most requests. */
  readonly skills: ReadonlyArray<SkillReuse>
}

/** About what a model writes for one beat: captions, a scene and a question, with the prompt around them. */
export const TOKENS_PER_BEAT = 1_800

const share = (part: number, whole: number) => (whole === 0 ? 0 : part / whole)

/**
 * How much of the teaching came from saved beats. `covered` names the skills that have one now, and `skills` any the
 * course has that nobody has asked about yet, so the report shows where a saved beat would pay off before it's needed.
 */
export const reuseRateReport = (
  outcomes: ReadonlyArray<ServeOutcome>,
  covered: ReadonlySet<SkillId> = new Set(),
  skills: ReadonlyArray<SkillId> = []
): ReuseRateReport => {
  const bySkill = new Map<SkillId, { requests: number; reused: number }>(
    skills.map((skill) => [skill, { requests: 0, reused: 0 }])
  )
  for (const { reused, skillId } of outcomes) {
    const counted = bySkill.get(skillId) ?? { requests: 0, reused: 0 }
    bySkill.set(skillId, { requests: counted.requests + 1, reused: counted.reused + (reused ? 1 : 0) })
  }
  const rows = Array.from(bySkill, ([skillId, { requests, reused }]) => ({
    skillId,
    requests,
    reused,
    rate: share(reused, requests),
    covered: covered.has(skillId)
  })).toSorted((a, b) => b.requests - b.reused - (a.requests - a.reused) || b.requests - a.requests)
  const reused = outcomes.filter((outcome) => outcome.reused).length
  return {
    requests: outcomes.length,
    reused,
    written: outcomes.length - reused,
    rate: share(reused, outcomes.length),
    coverage: share(rows.filter((row) => row.covered).length, rows.length),
    tokensSaved: reused * TOKENS_PER_BEAT,
    skills: rows
  }
}
