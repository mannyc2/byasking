/* oxlint-disable typescript/no-explicit-any, effecttsgo/any-unknown-in-error-context --
   The handlers are built from a record of contracts, so nothing inside this file knows their types. `serveHttpApi`'s
   own signature states them again for its callers. */
import { type Array as Arr, Effect, Layer, Schema } from "effect"
import * as McpSchema from "effect/ai/McpSchema"
// lint-allow no-core-adapters: a type only, the router's own marker for a service each request provides
import type { Request } from "effect/http/HttpRouter"
import type * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import type * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import type * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import type { Dependencies, Implementations, Runnable } from "./contract.ts"
import { inputPart } from "./endpoint.ts"
import type { HttpContract } from "./toHttpApi.ts"

type ServedContract = HttpContract & Runnable
type Served = Readonly<Record<string, Arr.NonEmptyReadonlyArray<ServedContract>>>
type ContractsOf<G extends Served> = G[keyof G][number]

// Group handlers with their endpoints left open, so a record built from contracts can fill them.
type Unanswered = HttpApiBuilder.Handlers<any, any>
type Answered = HttpApiBuilder.Handlers<any, any, any>

type Answer = (request: Readonly<Record<string, unknown>>) => Effect.Effect<unknown, unknown, unknown>

const isInputRequired = Schema.is(McpSchema.InputRequired)
// Over HTTP the learner is signed in to our own pages, so there is no client to pause and ask.
const pausedOverHttp = (name: string) => new Error(`${name} paused for input, which HTTP has no way to answer`)

const serveGroup = (api: HttpApi.HttpApi<string, any>, group: string, contracts: ReadonlyArray<ServedContract>) =>
  HttpApiBuilder.group(api, group, (handlers: Unanswered) =>
    Effect.gen(function* () {
      const answers = new Map<string, Answer>()
      for (const contract of contracts) {
        const run = yield* contract.service
        const part = inputPart(contract.endpoint)
        answers.set(contract.contractName, (request) =>
          run(request[part] ?? {}).pipe(
            Effect.catchIf(isInputRequired, () => Effect.die(pausedOverHttp(contract.contractName)))
          )
        )
      }
      const answered: Answered = handlers.handleAll(Object.fromEntries(answers))
      return answered
    })
  )

/** The server side of `toHttpApi`: every endpoint answered by its capability. Give it the same groups. */
export const serveHttpApi = <Groups extends HttpApiGroup.Constraint, const G extends Served>(
  api: HttpApi.HttpApi<"TutorApi", Groups>,
  contracts: G
): Layer.Layer<
  HttpApiGroup.ToService<"TutorApi", Groups>,
  never,
  | Implementations<ContractsOf<G>>
  | HttpApiEndpoint.Middleware<HttpApiGroup.Endpoints<Groups>>
  | Request.From<"Requires", Dependencies<ContractsOf<G>>>
> => Layer.mergeAll(Layer.empty, ...Object.entries(contracts).map(([id, group]) => serveGroup(api, id, group)))

/** Mounts a projected HTTP API onto an Effect HttpRouter. */
export const routeHttpApi = HttpApiBuilder.layer
