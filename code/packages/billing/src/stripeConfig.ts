import { Config, Context, Layer, Option, type Redacted } from "effect"

/** What talking to Stripe takes. */
export interface StripeSettings {
  readonly secretKey: Redacted.Redacted<string>
  /** Signs the events sent to our endpoint. Another secret than the API key, and only ever used to check with. */
  readonly webhookSecret: Redacted.Redacted<string>
  /** The recurring price of the paid plan. */
  readonly proPriceId: string
}

/** Stripe's settings, or none on a stage that sells nothing. There, plans read as free and checkout says why not. */
export class StripeConfig extends Context.Service<StripeConfig, Option.Option<StripeSettings>>()(
  "@tutor/billing/stripeConfig"
) {
  /** From `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `STRIPE_PRO_PRICE_ID`. All three, or none. */
  static readonly layerConfig = Layer.effect(
    StripeConfig,
    Config.option(
      Config.all({
        secretKey: Config.Redacted("STRIPE_SECRET_KEY"),
        webhookSecret: Config.Redacted("STRIPE_WEBHOOK_SECRET"),
        proPriceId: Config.NonEmptyString("STRIPE_PRO_PRICE_ID")
      })
    )
  )
  static readonly none = Layer.succeed(StripeConfig, Option.none())
  static readonly with = (settings: StripeSettings) => Layer.succeed(StripeConfig, Option.some(settings))
}
