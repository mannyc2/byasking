import { Effect, Schema } from "effect"
import { defineContract, modelText } from "@tutor/capability"
import { EventId, Level, SessionHandle, SkillId } from "@tutor/domain"
import { Declared, writeRefusals } from "../declared.ts"
import { LearnerStore } from "../ports/LearnerStore.ts"
import { DATA_NOTE, Instant, NextSkill } from "../views.ts"

export const RequestLevelChange = Schema.Struct({
  eventId: EventId,
  sessionId: SessionHandle,
  skillId: SkillId,
  expectedLevel: Level,
  to: Level
})
export type RequestLevelChange = typeof RequestLevelChange.Type

export const LevelView = Schema.Struct({
  level: Level,
  dueAt: Schema.NullOr(Instant),
  nextSkill: Schema.NullOr(NextSkill)
})
export type LevelView = typeof LevelView.Type

export const requestLevelChange = defineContract("request_level_change", {
  description:
    "Move a skill up one level once it's earned, or down any amount. expectedLevel is the level you last " +
    "saw; if it changed since, nothing happens and you get the current one. A raise that isn't earned yet says " +
    `what's missing. ${DATA_NOTE}`,
  scope: "tutor:write",
  input: RequestLevelChange,
  output: LevelView,
  errors: [
    Declared.SessionClosed,
    Declared.UnknownSkill,
    Declared.StaleLevel,
    Declared.LevelChangeNotEarned,
    ...writeRefusals
  ],
  annotations: { title: "Change a skill's level", readOnly: false, destructive: false, idempotent: true },
  dependencies: [LearnerStore],
  http: { method: "POST", path: "/api/levels" },
  mcp: {
    exposed: true,
    toModelOutput: ({ level, nextSkill }) =>
      modelText(
        nextSkill === null
          ? `Now level ${level}. Every skill in the course is ready.`
          : `Now level ${level}. Next skill: ${nextSkill.skillId}.`
      )
  }
})

export const Levels = requestLevelChange.layer((input) =>
  LearnerStore.use((store) => store.requestLevelChange(input)).pipe(Effect.unwrapReason("WriteRefused"))
)
