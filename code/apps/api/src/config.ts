import { Config, Context, Effect, Layer, Struct } from "effect"

/** What names the site: the zone it lives under, and the stage. */
const siteConfig = Config.all({
  domain: Config.String("TUTOR_DOMAIN"),
  stage: Config.String("STAGE").pipe(Config.withDefault("dev"))
})

/** Secrets. On Cloudflare, Alchemy makes these and keeps them in its state, so nobody types them in. */
const secretConfig = Config.all({
  consentSecret: Config.Redacted("CONSENT_SECRET"),
  tokenEdgeKey: Config.Redacted("TOKEN_EDGE_KEY"),
  analyticsKey: Config.Redacted("ANALYTICS_KEY"),
  turnstileSiteKey: Config.String("TURNSTILE_SITE_KEY"),
  turnstileSecret: Config.Redacted("TURNSTILE_SECRET")
})

export type SiteSettings = Config.Success<typeof siteConfig>
export type SecretSettings = Config.Success<typeof secretConfig>

export class WorkerConfig extends Context.Service<WorkerConfig, SiteSettings & SecretSettings>()("tutor/api/WorkerConfig") {
  /** Everything from the environment: a local run, or a test with its own ConfigProvider. */
  static readonly layerConfig = Layer.effect(
    this,
    Effect.map(Effect.all([siteConfig, secretConfig]), ([site, secrets]) => Struct.assign(site, secrets))
  )

  /** The deployed Worker: the site's names are known when it starts, and the secrets are read from its bindings. */
  static readonly layerBindings = <R>(
    site: SiteSettings,
    secrets: { readonly [K in keyof SecretSettings]: Effect.Effect<SecretSettings[K], never, R> }
  ) => Layer.effect(this, Effect.map(Effect.all(secrets), (values) => Struct.assign(site, values)))
}
