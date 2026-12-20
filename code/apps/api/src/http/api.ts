import { Effect, Layer } from "effect"
import { HttpRouter } from "effect/http"
import * as HttpApiScalar from "effect/http-api/HttpApiScalar"
import { routeHttpApi } from "@tutor/capability"
import { CurrentPrincipal, HttpCapabilities, TutorApi, TutorApiHandlers } from "@tutor/core"
import { GradeBook } from "@tutor/core/capabilities/grades"
import { SettingsStore } from "@tutor/core/capabilities/settings"
import { SkillMapEditor } from "@tutor/core/capabilities/skillMap"
import { DiagramStore } from "@tutor/core/ports/DiagramStore"
import { KeyVault } from "@tutor/core/ports/KeyVault"
import { StageStore } from "@tutor/core/ports/StageStore"
import { accountPorts, diagramClient, skillMapClient, stageClient } from "@tutor/learner-store"
import { WebAuthMiddleware } from "../auth/middleware.ts"
import { LearnerAccounts } from "../background/deleteAccount.ts"
import { WorkerConfig } from "../config.ts"
import { LearnerBoards } from "../services.ts"
import { isLocalStage } from "../site.ts"
import { LearnerDiagrams } from "./diagramRoutes.ts"
import { Stages } from "./stageRoutes.ts"

/** The stage and the diagrams of each learner, for the routers that serve them, over the learner's own object. */
export const BoardsLive = Layer.mergeAll(
  Layer.effect(
    Stages,
    Effect.map(LearnerBoards, (boards) => Stages.of({ of: (caller) => stageClient(boards.object(caller)) }))
  ),
  Layer.effect(
    LearnerDiagrams,
    Effect.map(LearnerBoards, (boards) =>
      LearnerDiagrams.of({ of: (principal) => diagramClient(boards.object(principal), principal) })
    )
  )
)

/**
 * The caller's own ports, after whichever middleware said who they are: their stage, diagrams, skill map, settings,
 * key vault and grade book, each over their object. Nothing is opened until a capability calls it.
 */
export const LearnerPortsMiddleware = HttpRouter.middleware<{
  provides: StageStore | DiagramStore | SkillMapEditor | SettingsStore | KeyVault | GradeBook
}>()(
  Effect.gen(function* () {
    const stages = yield* Stages
    const diagrams = yield* LearnerDiagrams
    const boards = yield* LearnerBoards
    const accounts = yield* LearnerAccounts
    return (handler) =>
      Effect.flatMap(CurrentPrincipal, (caller) => {
        const account = accountPorts(accounts.object(caller), caller)
        return handler.pipe(
          Effect.provideService(StageStore, stages.of(caller)),
          Effect.provideService(DiagramStore, diagrams.of(caller)),
          Effect.provideService(SkillMapEditor, skillMapClient(boards.object(caller), caller)),
          Effect.provideService(SettingsStore, account.settings),
          Effect.provideService(KeyVault, account.vault),
          Effect.provideService(GradeBook, account.grades)
        )
      })
  })
)

/** The typed web API under /api, for the signed-in learner. */
export const ApiRoutes = routeHttpApi(TutorApi).pipe(
  Layer.provide(TutorApiHandlers),
  Layer.provide(HttpCapabilities),
  Layer.provide(LearnerPortsMiddleware.combine(WebAuthMiddleware).layer)
)

/** An API reference at /api/docs, on a developer's own stage only. */
export const ApiDocs = Layer.unwrap(
  Effect.map(WorkerConfig, ({ stage }) =>
    isLocalStage(stage) ? HttpApiScalar.layer(TutorApi, { path: "/api/docs" }) : Layer.empty
  )
)
