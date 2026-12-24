import { Console, type Context, Effect, Layer, References } from "effect"
import { BillingDbMemory } from "@tutor/billing/db/memory"
import { BeatCheck, CorpusSearchLive, CourseStoreLive, VectorIndex } from "@tutor/course"
import { CourseDbMemory } from "@tutor/course/db/memory"
import { siteOrigin } from "@tutor/api/site"
import { billingWith } from "@tutor/api/services"
import { TurnstileVerifier } from "@tutor/api/auth/turnstile"
import { AccountAccessLive, signInRecordsOver } from "@tutor/api/workflows/bindings"
import { type globalDatabase, USERS } from "./directory.ts"
import {
  CryptoLive,
  fakeBindings,
  type Outside as AppOutside,
  RouteServices,
  settingsFrom
} from "@tutor/api/testing/bindings"
import type { learnerObjects } from "@tutor/api/testing/learnerObjects"
import type { ModelCall, outsideWorld } from "./fakes.ts"

/** The platform's own model key. A learner without a key of their own must never be lent it. */
export const PLATFORM_KEY = "sk-ant-api03-platform-key-that-must-never-be-lent"

/** The secret Stripe signs its webhooks with, for a test to sign one as Stripe would. */
export const STRIPE_WEBHOOK_SECRET = "whsec_e2e-webhook-secret"

/**
 * The Worker's settings on a developer's stage, with the platform key set so a fallback to it would show, and Stripe
 * in test mode.
 */
const ENV = {
  TUTOR_DOMAIN: "tutor.test",
  STAGE: "dev",
  CONSENT_SECRET: "e2e-consent-secret-at-least-32-characters",
  TOKEN_EDGE_KEY: "e2e-token-edge-key-at-least-32-characters",
  TURNSTILE_SITE_KEY: "site-key",
  TURNSTILE_SECRET: "turnstile-secret",
  ANTHROPIC_API_KEY: PLATFORM_KEY,
  STRIPE_SECRET_KEY: "sk_test_e2e-stripe-secret-key",
  STRIPE_WEBHOOK_SECRET,
  STRIPE_PRO_PRICE_ID: "price_e2e_pro"
}

/** The site the stack stands at. */
export const ORIGIN = siteOrigin(ENV.TUTOR_DOMAIN, ENV.STAGE)

/** What the stack did that leaves it: besides what the app itself does, the lines it logged and what it asked of whom. */
export interface Outside extends AppOutside {
  readonly lines: Array<string>
  readonly model: ReadonlyArray<ModelCall>
  /** What was asked of Stripe. */
  readonly stripe: ReadonlyArray<{ readonly path: string; readonly form: URLSearchParams }>
}

/** The fakes and records the stack's services are made over. */
export interface StackParts {
  readonly clock: Context.Context<never>
  readonly global: ReturnType<typeof globalDatabase>
  readonly objects: ReturnType<typeof learnerObjects>
  readonly world: ReturnType<typeof outsideWorld>
  readonly outside: Outside
  /** When each person last signed in, by user id, on the stack's clock. */
  readonly signedIn: ReadonlyMap<string, number>
  /** Settings over {@link ENV}, as a stage might set them. */
  readonly env: Readonly<Record<string, string>>
}

/** The Worker's bindings, as Cloudflare hands them over, over the fakes. */
const bindings = ({ global, objects, outside, signedIn }: StackParts) => {
  const recording: Console.Console = {
    ...globalThis.console,
    info: (...args) => void outside.lines.push(args.join(" ")),
    error: (...args) => void outside.lines.push(args.join(" ")),
    warn: (...args) => void outside.lines.push(args.join(" "))
  }
  return Layer.mergeAll(
    fakeBindings({
      d1: global.d1,
      objects,
      outside,
      users: USERS,
      // Someone the test never signed in did so too long ago for anything that asks for a fresh sign-in.
      signedInAt: ({ id }) => Effect.sync(() => signedIn.get(id) ?? 0)
    }),
    signInRecordsOver(global.d1),
    Layer.succeed(Console.Console, recording),
    // The drivers log every query at Info. Warnings and failures are what a run needs to show.
    Layer.succeed(References.MinimumLogLevel, "Warn")
  )
}

/** The shared catalogue on SQLite, as the Worker has it on D1, with no vector index bound. */
const Catalogue = BeatCheck.layer.pipe(
  Layer.provideMerge(CourseStoreLive),
  Layer.provideMerge(CorpusSearchLive),
  Layer.provide([CourseDbMemory, VectorIndex.none])
)

/**
 * Every service the Worker runs its routes and background work with, over the fakes, on the stack's clock. Billing is on
 * SQLite as the Worker has it on D1, and calls Stripe through the outside world. `instead` gives some of the bindings in
 * place of the fakes, as the dev server does for signing in and the live socket.
 */
export const stackServices = (parts: StackParts, instead: Layer.Layer<never> = Layer.empty) =>
  Layer.mergeAll(RouteServices, TurnstileVerifier.layer, AccountAccessLive).pipe(
    Layer.provideMerge(Layer.mergeAll(Catalogue, billingWith(BillingDbMemory))),
    Layer.provideMerge(Layer.mergeAll(bindings(parts), instead)),
    Layer.provideMerge(Layer.mergeAll(settingsFrom({ ...ENV, ...parts.env }), CryptoLive, parts.world.layer)),
    Layer.provideMerge(Layer.succeedContext(parts.clock))
  )
