/** What a turn's model rounds run with: the tools there are here, what answers them, and the stores they write to. */
import { Context, Effect, Layer, Option, Stream } from "effect"
import { Digest } from "effect/crypto"
import type { Chat, LanguageModel, Response } from "effect/ai"
import type { Dependencies } from "@tutor/capability"
import { CurrentPrincipal, WebApp } from "@tutor/core"
import { CorpusSearch } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { DiagramStore, type StoredDiagram } from "@tutor/core/ports/DiagramStore"
import { StageStore } from "@tutor/core/ports/StageStore"
import type { DiagramId } from "@tutor/domain"
import { DecisionGrader } from "./grader.ts"
import { HostedStores } from "./hostedStores.ts"
import type { CurrentExchange } from "./recordAnswer.ts"
import { stageBench, talkBench } from "./toolbench.ts"
import {
  AgentCapabilities,
  type agentContracts,
  AgentTools,
  type agentTools,
  TalkCapabilities,
  TalkTools
} from "./tools.ts"

/**
 * What a turn's tools need from the request: who is asking, their store and their jobs. Their stage and diagrams come
 * from `HostedStores`, so a route that serves the tutor needn't know of them.
 */
export type TurnServices = Exclude<
  Dependencies<(typeof agentContracts)[number]>,
  CurrentExchange | DiagramStore | StageStore
>

/** A part of a reply, with what each hosted tool answers. What a tool was called with is the model's and stays unread. */
export type TurnPart = Response.StreamPart<(typeof agentTools)["tools"], "opaque">

/** One turn's tools, held by whichever agent is running here. */
export interface Workbench {
  /** Whether the tools that draw and look things up are among them. */
  readonly stage: boolean
  /** The model's rounds over the tools, until it answers in words or reaches the cap. */
  readonly rounds: (
    chat: Context.Service.Shape<typeof Chat.Chat>,
    ask: { readonly prompt: string; readonly maxSteps: number }
  ) => Stream.Stream<TurnPart, unknown, TurnServices | CurrentExchange | LanguageModel.LanguageModel>
  /** A diagram the turn showed, as it is stored. */
  readonly diagram: (id: DiagramId) => Effect.Effect<Option.Option<StoredDiagram>, never, CurrentPrincipal>
}

/** Talk alone: there is no stage, diagram store or catalogue where this runs. */
export const talkWorkbench: Workbench = {
  stage: false,
  rounds: (chat, ask) =>
    chat
      .streamText({ ...ask, toolkit: talkBench })
      .pipe(
        Stream.provide(
          TalkTools.layer.pipe(Layer.provide(TalkCapabilities), Layer.provide(DecisionGrader.decisionLayer))
        )
      ),
  diagram: () => Effect.succeedNone
}

/** Every hosted tool, over the caller's own stage and diagrams, and the catalogue their courses come from. */
export const stageWorkbench = Effect.gen(function* () {
  const stores = yield* HostedStores
  const context = yield* Effect.context<CourseStore | CorpusSearch | Digest.Digest | WebApp>()
  const shared = Layer.succeedContext(Context.pick(CourseStore, CorpusSearch, Digest.Digest, WebApp)(context))
  const mine = Effect.map(CurrentPrincipal, stores.of)
  const tools = AgentTools.layer.pipe(
    Layer.provide(AgentCapabilities),
    Layer.provide(DecisionGrader.decisionLayer),
    Layer.provide(shared)
  )
  const bench: Workbench = {
    stage: true,
    rounds: (chat, ask) =>
      Stream.unwrap(
        Effect.map(mine, ({ diagrams, stage }) =>
          chat
            .streamText({ ...ask, toolkit: stageBench })
            .pipe(
              Stream.provide(tools),
              Stream.provideContext(Context.add(Context.make(DiagramStore, diagrams), StageStore, stage))
            )
        )
      ),
    diagram: (id) => Effect.flatMap(mine, ({ diagrams }) => diagrams.get(id))
  }
  return bench
})
