import { Effect, Option } from "effect"
import { WriteRefused } from "@tutor/domain"
import { JobRunner, LearnerStore, type Principal, TranscriptStore } from "@tutor/core"
import { GradeBook } from "@tutor/core/capabilities/grades"
import { SettingsStore } from "@tutor/core/capabilities/settings"
import { SkillMapEditor } from "@tutor/core/capabilities/skillMap"
import { DiagramStore } from "@tutor/core/ports/DiagramStore"
import { type KeyStatus, KeyVault, noKey } from "@tutor/core/ports/KeyVault"
import { StageStore } from "@tutor/core/ports/StageStore"
import type { LearnerClient } from "./client.ts"

const DEFAULT_LIST_LIMIT = 50
const DEFAULT_TURN_LIMIT = 1000

/** The learner's Anthropic API key, by its name in their vault. */
export const ANTHROPIC_KEY = "anthropic_api_key"

const configured = (status: { readonly lastFour: string; readonly updatedAt: KeyStatus["updatedAt"] }): KeyStatus => ({
  configured: true,
  ...status
})

/** Every per-learner port `@tutor/core` needs, over a typed {@link LearnerClient}, bound to one caller. */
export const learnerPorts = (client: LearnerClient, principal: Principal) => {
  const forCaller =
    <I, A, E>(method: (call: { readonly principal: Principal; readonly input: I }) => Effect.Effect<A, E>) =>
    (input: I) =>
      method({ principal, input })
  return {
    store: LearnerStore.of({
      settings: client.settings({}),
      listCourses: client.listCourses({ principal }),
      getCourse: forCaller(client.getCourse),
      getDueReviews: forCaller(client.getDueReviews),
      getSkillHistory: forCaller(client.getSkillHistory),
      exportMyData: forCaller(client.exportMyData),
      createCourse: forCaller(client.createCourse),
      deleteCourse: forCaller(client.deleteCourse),
      startSession: forCaller(client.startSession),
      endSession: forCaller(client.endSession),
      recordCheck: (input, grade) => client.recordCheck({ principal, input, grade }),
      voidCheck: forCaller(client.voidCheck),
      requestLevelChange: forCaller(client.requestLevelChange)
    }),
    jobs: JobRunner.of({
      start: (request) => client.startImportJob({ principal, request }),
      get: (jobId) => client.getJob({ jobId }),
      list: client.listJobs({ limit: DEFAULT_LIST_LIMIT }),
      cancel: (jobId) => client.cancelJob({ jobId }),
      submitInput: (jobId, input) => client.submitJobInput({ jobId, input })
    }),
    transcripts: TranscriptStore.of({
      appendTurns: (turns) =>
        client.appendTurns({ principal, turns }).pipe(
          Effect.mapBoth({
            onSuccess: ({ inserted }) => inserted,
            onFailure: (reason) => new WriteRefused({ reason })
          })
        ),
      listTurns: (externalSessionId) => client.listTurns({ externalSessionId, limit: DEFAULT_TURN_LIMIT, after: null })
    }),
    vault: KeyVault.of({
      putAnthropicKey: (value) => Effect.map(client.putSecret({ name: ANTHROPIC_KEY, value }), configured),
      getAnthropicKey: client.getSecret({ name: ANTHROPIC_KEY }),
      keyStatus: Effect.map(
        client.secretStatus({ name: ANTHROPIC_KEY }),
        Option.match({ onNone: () => noKey, onSome: configured })
      ),
      deleteAnthropicKey: client.deleteSecret({ name: ANTHROPIC_KEY })
    }),
    settings: SettingsStore.of({ get: client.preferences({}), update: client.updatePreferences }),
    grades: GradeBook.of({ correctGrade: forCaller(client.correctGrade) }),
    /** The object is the learner's, so no call to the stage names one: its methods are the store's own. */
    stage: StageStore.of(client),
    diagrams: DiagramStore.of({
      show: forCaller(client.showDiagram),
      patch: forCaller(client.patchDiagram),
      recordAction: forCaller(client.recordBoardAction),
      get: (diagramId) => client.getDiagram({ diagramId }),
      listForCourse: (courseId, skillId) => client.listDiagrams({ courseId, skillId: skillId ?? null })
    }),
    skillMaps: SkillMapEditor.of({
      edit: (input) => Effect.map(client.editSkillMap({ principal, input }), ({ map }) => map)
    })
  }
}
