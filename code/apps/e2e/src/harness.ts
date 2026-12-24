import { Clock, Effect, ManagedRuntime } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { AppRoutes } from "@tutor/api/app"
import { learnerOf } from "@tutor/api/auth/d1Session"
import { hourlySweep, runIngests } from "./background.ts"
import { globalDatabase, isPerson, type Person, USERS } from "./directory.ts"
import { type ModelBlock, type ModelCall, type ModelUsage, outsideWorld } from "./fakes.ts"
import { nothingYet } from "@tutor/api/testing/bindings"
import { learnerObjects, type SchedulerKind } from "@tutor/api/testing/learnerObjects"
import { ORIGIN, type Outside, type StackParts, stackServices } from "./stackLayer.ts"

export { type Person, USERS } from "./directory.ts"
export { STRIPE_PAGE } from "./fakes.ts"
export { ORIGIN, type Outside, PLATFORM_KEY, STRIPE_WEBHOOK_SECRET } from "./stackLayer.ts"

/** Where the stack's clock starts: a Monday morning, UTC. */
export const START = Date.UTC(2026, 11, 21, 9)

export interface StackOptions {
  readonly scheduler?: SchedulerKind
  /** How the model answers each call, by the call and its number from 1. */
  readonly model?: (call: ModelCall, n: number) => ReadonlyArray<ModelBlock>
  /** The tokens each model call reports, by the call and its number from 1. Ten in and five out unless this says so. */
  readonly usage?: (call: ModelCall, n: number) => ModelUsage
  /** Settings over the stage's own, such as `BILLING_PRO_CAP_CENTS`. */
  readonly env?: Readonly<Record<string, string>>
}

/** Builds the stack: its clock first, set to {@link START}, then the fakes, the services over them, and the routes. */
const assemble = (options: StackOptions) =>
  Effect.gen(function* () {
    const clockRuntime = ManagedRuntime.make(TestClock.layer())
    const clock = yield* clockRuntime.contextEffect
    yield* TestClock.setTime(START).pipe(Effect.provideContext(clock))
    const world = outsideWorld(options.model ?? (() => [{ type: "text", text: "Hello." }]), options.usage)
    const outside: Outside = {
      ...nothingYet(),
      lines: [],
      model: world.calls,
      stripe: world.stripe
    }
    const parts = {
      clock,
      global: globalDatabase(),
      objects: learnerObjects({ clock, scheduler: options.scheduler ?? "ladder" }),
      world,
      outside,
      signedIn: new Map<string, number>(),
      env: options.env ?? {}
    } satisfies StackParts
    const runtime = ManagedRuntime.make(stackServices(parts))
    const services = yield* runtime.contextEffect
    const handler = yield* HttpRouter.toHttpEffect(AppRoutes).pipe(Effect.scoped, Effect.provideContext(services))
    return { ...parts, clockRuntime, runtime, handler }
  })

/** A response's body: JSON when it says it is, the text otherwise. */
const bodyOf = (res: Response) =>
  res
    .text()
    .then((text): unknown =>
      res.headers.get("content-type")?.includes("json") && text !== "" ? JSON.parse(text) : text
    )

/** The stack as a test drives it, through Promises, as a browser, an agent or Cloudflare would. */
const driving = ({
  clockRuntime,
  global,
  handler,
  objects,
  outside,
  runtime,
  signedIn
}: Effect.Success<ReturnType<typeof assemble>>) => {
  const now = () => clockRuntime.runPromise(Clock.currentTimeMillis)
  /** One request to the Worker, as Cloudflare would hand it over. */
  const call = (path: string, init?: RequestInit): Promise<Response> =>
    runtime.runPromise(
      handler.pipe(
        Effect.provideService(
          HttpServerRequest.HttpServerRequest,
          HttpServerRequest.fromWeb(new Request(new URL(path, ORIGIN), init))
        ),
        Effect.map(HttpServerResponse.toWeb),
        Effect.scoped
      )
    )
  /** Runs an effect on the stack's own services: its directory, catalogue, objects and clock. */
  const run = <A, E>(effect: Effect.Effect<A, E, ManagedRuntime.ManagedRuntime.Services<typeof runtime>>) =>
    runtime.runPromise(effect)

  return {
    call,
    global,
    now,
    objects,
    outside,
    run,
    /** Moves every clock in the stack on: the Worker's, the objects' and the directory's. */
    advance: (duration: Parameters<typeof TestClock.adjust>[0]) => clockRuntime.runPromise(TestClock.adjust(duration)),
    /** A call from the person's own page, signed in, the way the browser sends one. */
    page: (who: Person, path: string, init: { readonly method?: string; readonly body?: unknown } = {}) =>
      call(path, {
        method: init.method ?? "GET",
        headers: {
          cookie: `test_session=${who}`,
          origin: ORIGIN,
          "sec-fetch-site": "same-origin",
          "content-type": "application/json"
        },
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) })
      }).then((res) => bodyOf(res).then((json) => ({ status: res.status, headers: res.headers, json }))),
    /** Signs the person in by magic link now, as Better Auth records it: the step-up guard counts from here. */
    signIn: (who: Person) =>
      now().then((at) => {
        signedIn.set(USERS[who].id, at)
        global.recordSignIn(USERS[who], at)
      }),
    /** The learner a person is, made on their first sign-in, as the directory has it. */
    learnerFor: (who: Person) => run(learnerOf(USERS[who])),
    /** Runs every learner's alarm that is due by now, as Cloudflare would. Answers whose ran. */
    fireAlarms: () =>
      now().then((at) => {
        const due = objects.learners().filter((learnerId) => (objects.host(learnerId).alarm ?? Infinity) <= at)
        return due
          .reduce((done, learnerId) => done.then(() => objects.alarm(learnerId)), Promise.resolve())
          .then(() => due)
      }),
    /** One firing of the hourly cron, deletion workflows and all. */
    sweep: () => run(hourlySweep),
    /** Runs every corpus ingest an upload has started since the last time, as Cloudflare would. Answers their reports. */
    ingest: () => run(runIngests(outside.ingests.splice(0))),
    dispose: () =>
      runtime
        .dispose()
        .then(() => objects.dispose())
        .then(() => clockRuntime.dispose())
  }
}

/**
 * The whole API in process: the real routes as the Worker mounts them, each learner's real object over SQLite, the
 * global directory on a D1 over SQLite, the catalogue on SQLite, the OAuth store on SQLite, and one clock for all of it
 * that a test moves. Only the outside world is fake: sign-in is a test cookie, mail, queues and logs are recorded,
 * Turnstile passes, and the model is Anthropic's API answering as `model` says. Everyone has just signed in.
 */
export const makeStack = (options: StackOptions = {}) =>
  Effect.runPromise(assemble(options))
    .then(driving)
    .then((stack) =>
      Promise.all(
        Object.keys(USERS)
          .filter(isPerson)
          .map((who) => stack.signIn(who))
      ).then(() => stack)
    )

export type Stack = Awaited<ReturnType<typeof makeStack>>
