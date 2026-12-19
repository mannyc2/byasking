import { Context, Effect, Layer } from "effect"
import type { CheckKind, Confidence, Grader as GradedBy, HintCount, Level, Outcome, SkillId } from "@tutor/domain"

/** A check as the tutoring agent saw it. */
export interface ReportedCheck {
  readonly skillId: SkillId
  readonly kind: CheckKind
  readonly outcome: Outcome
  readonly prompted: boolean
  readonly hintCount: HintCount
  readonly confidence: Confidence | null
  readonly targetLevel: Level
}

export interface Grade {
  readonly outcome: Outcome
  readonly grader: GradedBy
}

/** Decides a check's outcome before it is recorded. */
export class Grader extends Context.Service<
  Grader,
  {
    readonly grade: (check: ReportedCheck) => Effect.Effect<Grade>
  }
>()("@tutor/core/ports/Grader") {
  /** Takes the agent's word for it. */
  static readonly reported = Layer.succeed(Grader, {
    grade: ({ outcome }) => Effect.succeed({ outcome, grader: { _tag: "Agent" } })
  })
}
