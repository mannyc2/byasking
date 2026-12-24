import { Context, Effect, Layer, Schema } from "effect"
import * as McpSchema from "effect/ai/McpSchema"
import * as Prompt from "effect/ai/Prompt"
import { type EndpointOf, endpointOf, type HttpRoute, type InputSchema, type NamesInput } from "./endpoint.ts"
import { implement } from "./implement.ts"
import type { Scope } from "./scope.ts"
import { toolOf } from "./tool.ts"

/** Any service's key. Keys are invariant in both parameters, so nothing narrower holds them all. */
// oxlint-disable-next-line typescript/no-explicit-any -- invariant, as above
export type AnyKey = Context.Key<any, any>

export interface Annotations {
  readonly title: string
  readonly readOnly: boolean
  readonly destructive?: boolean | undefined
  readonly idempotent?: boolean | undefined
  readonly openWorld?: boolean | undefined
}

/** A tool result for the model as one piece of text. */
export const modelText = (text: string): ReadonlyArray<Prompt.ToolModelOutputPart> => [Prompt.textPart({ text })]

/** How a contract shows up over MCP. A contract without one, or with `exposed: false`, is never a tool. */
export interface McpSurface<O extends Schema.Top, Exposed extends boolean, Elicits extends boolean, Surface> {
  readonly exposed: Exposed
  /** `_meta` on the tool's listing, such as the MCP App that renders its result. */
  readonly meta?: Readonly<Record<string, unknown>> | undefined
  /** The handler may stop to ask the learner something, so `InputRequired` joins the declared failures. */
  readonly usesElicitation?: Elicits | undefined
  /** What the model reads instead of the whole result. The structured result still goes to the client. */
  readonly toModelOutput?: ((output: O["Type"]) => ReadonlyArray<Prompt.ToolModelOutputPart>) | undefined
  /** Whether a client that can do this much should see the tool. */
  readonly visibleWhen?: ((surface: Surface) => boolean) | undefined
}

interface Spec<I extends InputSchema, O extends Schema.Top, E, D, Http extends HttpRoute | undefined> {
  readonly description: string
  readonly scope: Scope
  readonly input: I
  readonly output: O
  /** The declared failures, each annotated with its HTTP status. Anything else a handler fails with is a defect. */
  readonly errors: E
  readonly annotations: Annotations
  /** Services that differ per request, such as the caller. Each surface provides them after it authenticates. */
  readonly dependencies: D
  readonly http?: Http | undefined
}

/** A contract's schemas and surfaces. One that is a tool says how, so `mcp` is there whenever `exposed` is true. */
export type ContractSpec<
  I extends InputSchema,
  O extends Schema.Top,
  E extends ReadonlyArray<Schema.Top>,
  D extends ReadonlyArray<AnyKey>,
  Http extends HttpRoute | undefined,
  Exposed extends boolean,
  Elicits extends boolean,
  Surface
> = Spec<I, O, E, D, Http> &
  (Exposed extends true
    ? { readonly mcp: McpSurface<O, Exposed, Elicits, Surface> }
    : { readonly mcp?: McpSurface<O, Exposed, Elicits, Surface> | undefined })

/** The service identifier of one capability, told apart by name. */
export interface CapabilityId<Name extends string> {
  readonly _: unique symbol
  readonly capability: Name
}

/** `InputRequired`, for a contract that may stop to ask the learner something. */
type Paused<Elicits extends boolean> = Elicits extends true ? McpSchema.InputRequired : never

/** Where an HTTP request carries a contract's input: what its path names, and the rest in its body or query string. */
export interface HttpRequestInput<A> {
  readonly params?: Partial<A> | undefined
  readonly payload?: Partial<A> | undefined
  readonly query?: Partial<A> | undefined
}

/** A contract answering its HTTP endpoint. */
export type HttpAnswer<In, A, E, R> = (request: HttpRequestInput<In>) => Effect.Effect<A, E, R>

// Over HTTP the learner is signed in to our own pages, so there is no client to pause and ask.
const pausedOverHttp = (name: string) => new Error(`${name} paused for input, which HTTP has no way to answer`)
const isInputRequired = Schema.is(McpSchema.InputRequired)

// The signature says what a route carries; the body reads it. The path's part and the rest never share a field, and a
// route that reads nothing carries nothing, which is NoInput's empty record.
function inputOf<In>(request: HttpRequestInput<In>): In
function inputOf({ params, payload, query }: HttpRequestInput<unknown>) {
  const rest = payload ?? query
  return params === undefined ? (rest ?? {}) : { ...rest, ...params }
}

/** Runs a capability for its endpoint. A pause for input is a bug there: HTTP has no one to ask. */
const answerOverHttp =
  <In, A, E, R>(
    name: string,
    run: (input: In) => Effect.Effect<A, E | McpSchema.InputRequired, R>
  ): HttpAnswer<In, A, E, R> =>
  (request) =>
    run(inputOf(request)).pipe(Effect.catchIf(isInputRequired, () => Effect.die(pausedOverHttp(name))))

/**
 * One capability: a service whose value runs it, with the one schema source every surface is projected from as
 * statics. `tool`, `endpoint` and `answer` are the projections; `layer` gives it an implementation.
 */
export const defineContract = <
  const Name extends string,
  I extends InputSchema,
  O extends Schema.Top,
  const E extends ReadonlyArray<Schema.Top>,
  const D extends ReadonlyArray<AnyKey>,
  const Http extends HttpRoute | undefined = undefined,
  const Exposed extends boolean = false,
  const Elicits extends boolean = false,
  Surface = unknown
>(
  name: Name,
  spec: ContractSpec<I, O, E, D, Http, Exposed, Elicits, Surface> & {
    readonly http?: NamesInput<NoInfer<I>, NoInfer<Http>> | undefined
  }
) => {
  type Dependencies = Context.Service.Identifier<D[number]>
  type Run = (input: I["Type"]) => Effect.Effect<O["Type"], E[number]["Type"] | Paused<Elicits>, Dependencies>

  return class extends Context.Service<CapabilityId<Name>, Run>()(`@tutor/capability/contract/${name}`) {
    static readonly contractName = name
    static readonly spec = spec
    static readonly tool = toolOf(name, spec)
    static readonly service: Effect.Effect<Run, never, CapabilityId<Name>> = Effect.service(this)
    static readonly endpoint: EndpointOf<Name, I, O, E, Http> = endpointOf(name, spec)
    /** Answers the contract's endpoint: its input from where the route puts it, its declared failures as themselves. */
    static readonly answer: Effect.Effect<
      HttpAnswer<I["Type"], O["Type"], E[number]["Type"], Dependencies>,
      never,
      CapabilityId<Name>
    > = Effect.map(this.service, (run) =>
      answerOverHttp<I["Type"], O["Type"], E[number]["Type"], Dependencies>(name, run)
    )
    /** Implements the capability. Every call runs watched, whatever surface it came through. */
    static readonly layer = <EX = never, RX = never>(
      handler: Run | Effect.Effect<Run, EX, RX>
    ): Layer.Layer<CapabilityId<Name>, EX, RX> =>
      Layer.effect(
        this,
        Effect.map(Effect.isEffect(handler) ? handler : Effect.succeed(handler), (run) => implement(this, run))
      )
  }
}

/** What code that works over any contract can read from it. */
export interface AnyContract {
  readonly contractName: string
  readonly spec: {
    readonly description: string
    readonly scope: Scope
    readonly annotations: Annotations
    readonly dependencies: ReadonlyArray<AnyKey>
  }
}

/** Any contract along with the service that runs it. */
export interface Runnable extends AnyContract {
  // oxlint-disable-next-line typescript/no-explicit-any -- holds contracts of every input, output and requirement
  readonly service: Effect.Effect<(input: any) => Effect.Effect<any, any, any>, never, any>
}

/** The service identifiers of some contracts: what a surface over them needs implemented. */
export type Implementations<C extends Runnable> = Effect.Services<C["service"]>

/** What a contract's handler needs on each request. */
export type Dependencies<C extends AnyContract> = Context.Service.Identifier<C["spec"]["dependencies"][number]>

export type Input<C extends { readonly spec: { readonly input: Schema.Top } }> = C["spec"]["input"]["Type"]
export type Output<C extends { readonly spec: { readonly output: Schema.Top } }> = C["spec"]["output"]["Type"]
export type Failure<C extends { readonly spec: { readonly errors: ReadonlyArray<Schema.Top> } }> =
  C["spec"]["errors"][number]["Type"]
