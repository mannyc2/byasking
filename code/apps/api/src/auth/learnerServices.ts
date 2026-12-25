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
    const { own, transcripts, vault } = learnerPorts(learners.object(caller), caller)
    return Context.make(CurrentPrincipal, caller).pipe(
      Context.add(CurrentReader, { reader: { learnerId: caller.learnerId, courses: own } }),
      Context.add(LearnerStore, own),
      Context.add(JobRunner, own),
      Context.add(StageStore, own),
      Context.add(DiagramStore, own),
      Context.add(SkillMapEditor, own),
      Context.add(SettingsStore, own),
      Context.add(GradeBook, own),
      Context.add(TranscriptStore, transcripts),
      Context.add(KeyVault, vault)
    )
  }
})

type ServicesOf = Effect.Success<typeof learnerServices>

/** What {@link learnerServices} brings. */
export type LearnerServices = ReturnType<ServicesOf> extends Context.Context<infer Services> ? Services : never
