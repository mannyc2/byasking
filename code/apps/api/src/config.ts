import { Config, Context, Effect, Layer, Option, Redacted, Struct } from "effect"
import { WebApp } from "@tutor/core"
import { SCHEDULER_KINDS } from "@tutor/scheduler"
import { siteOrigin } from "./site.ts"

/** What names the site: the zone it lives under, and the stage. */
const siteConfig = Config.all({
  domain: Config.String("TUTOR_DOMAIN"),
  stage: Config.String("STAGE").pipe(Config.withDefault("dev"))
})

/** Secrets. On Cloudflare, Alchemy makes these and keeps them in its state, so nobody types them in. */
const secretConfig = Config.all({
  consentSecret: Config.Redacted("CONSENT_SECRET"),
  /** Signs personal tokens, as the version below. */
  tokenEdgeKey: Config.Redacted("TOKEN_EDGE_KEY"),
  tokenEdgeKeyVersion: Config.Int("TOKEN_EDGE_KEY_VERSION").pipe(Config.withDefault(1)),
  /** The key of the version before, whose tokens still work until the next rotation. */
  previousTokenEdgeKey: Config.option(Config.Redacted("TOKEN_EDGE_KEY_PREVIOUS")),
  turnstileSiteKey: Config.String("TURNSTILE_SITE_KEY"),
  turnstileSecret: Config.Redacted("TURNSTILE_SECRET")
})

export type SiteSettings = Config.Success<typeof siteConfig>
export type SecretSettings = Config.Success<typeof secretConfig>

export class WorkerConfig extends Context.Service<WorkerConfig, SiteSettings & SecretSettings>()(
  "@tutor/api/config/WorkerConfig"
) {
  /** Everything from the environment: a local run, or a test with its own ConfigProvider. */
  static readonly layerConfig = Layer.effect(
    this,
    Effect.map(Effect.all([siteConfig, secretConfig], { concurrency: 1 }), ([site, secrets]) =>
      Struct.assign(site, secrets)
    )
  )

  /** The deployed Worker: the site's names are known when it starts, and the secrets are read from its bindings. */
  static readonly layerBindings = <R>(
    site: SiteSettings,
    secrets: { readonly [K in keyof SecretSettings]: Effect.Effect<SecretSettings[K], never, R> }
  ) =>
    Layer.effect(
      this,
      Effect.map(Effect.all(secrets, { concurrency: 1 }), (values) => Struct.assign(site, values))
    )
}

/** Where a tool sends the learner for what only a signed-in page should take. */
export const WebAppLive = Layer.effect(
  WebApp,
  Effect.map(WorkerConfig, ({ domain, stage }) => ({ url: (path) => `${siteOrigin(domain, stage)}${path}` }))
)

/** An optional setting. Unset and empty are the same: CI passes a variable nobody defined as an empty string. */
const setting = (name: string) =>
  Config.option(Config.String(name)).pipe(Config.map(Option.filter((value) => value.trim() !== "")))

/** An optional amount of money, by its name. Anything but a whole number of cents stops the deploy. */
const cents = Effect.fnUntraced(function* (name: string) {
  const value = yield* setting(name)
  if (Option.isSome(value) && !/^\d+$/.test(value.value)) {
    return yield* Effect.die(new Error(`${name} is "${value.value}", and must be a whole number of cents.`))
  }
  return Option.match(value, { onNone: () => ({}), onSome: (amount) => ({ [name]: amount }) })
})

/**
 * What billing runs on: Stripe's two secrets and the paid plan's price, all three or none, and what our model may cost
 * where that isn't the default: a paid plan's month, one account's free lesson, and everyone's free use in a month. Half
 * of Stripe would sell a plan that never starts, so a deploy with it stops.
 */
const billingSettings = Effect.gen(function* () {
  const stripe = {
    STRIPE_SECRET_KEY: yield* setting("STRIPE_SECRET_KEY"),
    STRIPE_WEBHOOK_SECRET: yield* setting("STRIPE_WEBHOOK_SECRET"),
    STRIPE_PRO_PRICE_ID: yield* setting("STRIPE_PRO_PRICE_ID")
  }
  const missing = Object.entries(stripe).flatMap(([name, value]) => (Option.isNone(value) ? [name] : []))
  if (missing.length === 1 || missing.length === 2) {
    return yield* Effect.die(new Error(`Stripe needs ${missing.join(" and ")} as well. Set all three, or none.`))
  }
  return {
    ...Option.match(Option.all(stripe), {
      onNone: () => ({}),
      onSome: ({ STRIPE_PRO_PRICE_ID, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET }) => ({
        STRIPE_SECRET_KEY: Redacted.make(STRIPE_SECRET_KEY),
        STRIPE_WEBHOOK_SECRET: Redacted.make(STRIPE_WEBHOOK_SECRET),
        STRIPE_PRO_PRICE_ID
      })
    }),
    ...(yield* cents("BILLING_PRO_CAP_CENTS")),
    ...(yield* cents("BILLING_FREE_CENTS")),
    ...(yield* cents("BILLING_FREE_MONTH_CENTS"))
  }
})

/**
 * The Worker's settings beyond its bindings, read from the deployer's environment when it deploys: which scheduler
 * the learners' objects run (`ladder` unless SCHEDULER says `fsrs6`), the platform's model key if the stage has one, the
 * hosted tutor's model if it isn't the default, and billing's. A setting that isn't there is left out, never set empty.
 */
export const deployedSettings = Effect.gen(function* () {
  const scheduler = Option.getOrElse(yield* setting("SCHEDULER"), () => "ladder")
  if (!SCHEDULER_KINDS.some((known) => known === scheduler)) {
    return yield* Effect.die(
      new Error(`SCHEDULER is "${scheduler}", and must be one of ${SCHEDULER_KINDS.join(", ")}.`)
    )
  }
  const anthropicKey = yield* setting("ANTHROPIC_API_KEY")
  const agentModel = yield* setting("AGENT_MODEL")
  return {
    SCHEDULER: scheduler,
    ...Option.match(anthropicKey, { onNone: () => ({}), onSome: (key) => ({ ANTHROPIC_API_KEY: Redacted.make(key) }) }),
    ...Option.match(agentModel, { onNone: () => ({}), onSome: (model) => ({ AGENT_MODEL: model }) }),
    ...(yield* billingSettings)
  }
})
