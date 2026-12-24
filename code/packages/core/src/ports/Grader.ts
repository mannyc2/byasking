import { Context, Effect, Layer, Schema } from "effect"
import {
  type CheckKind,
  type Confidence,
  Grader as GradedBy,
  type HintCount,
  type Level,
  Outcome,
  type SkillId
} from "@tutor/domain"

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

export const Grade = Schema.Struct({ outcome: Outcome, grader: GradedBy })
export type Grade = typeof Grade.Type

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
