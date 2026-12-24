import { Context, Effect } from "effect"
import {
  CurrentPrincipal,
  CurrentReader,
  DiagramStore,
  GradeBook,
  JobRunner,
  KeyVault,
  LearnerStore,
  type Principal,
  SettingsStore,
  SkillMapEditor,
  StageStore,
  TranscriptStore
} from "@tutor/core"
import { learnerPorts } from "@tutor/learner-store"
import { Learners } from "../services.ts"

/**
 * Who is calling and everything of theirs, over their own object: what a capability needs, whichever surface it is
 * called through. Nothing is opened until a capability calls it.
 */
export const learnerServices = Effect.gen(function* () {
  const learners = yield* Learners
  return (caller: Principal) => {
    const ports = learnerPorts(learners.object(caller), caller)
    return Context.make(CurrentPrincipal, caller).pipe(
      Context.add(CurrentReader, { reader: { learnerId: caller.learnerId, courses: ports.store } }),
      Context.add(LearnerStore, ports.store),
      Context.add(JobRunner, ports.jobs),
      Context.add(TranscriptStore, ports.transcripts),
      Context.add(StageStore, ports.stage),
      Context.add(DiagramStore, ports.diagrams),
      Context.add(SkillMapEditor, ports.skillMaps),
      Context.add(SettingsStore, ports.settings),
      Context.add(KeyVault, ports.vault),
      Context.add(GradeBook, ports.grades)
    )
  }
})

/** What {@link learnerServices} brings. */
export type LearnerServices =
  | CurrentPrincipal
  | CurrentReader
  | DiagramStore
  | GradeBook
  | JobRunner
  | KeyVault
  | LearnerStore
  | SettingsStore
  | SkillMapEditor
  | StageStore
  | TranscriptStore
