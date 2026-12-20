import * as Alchemy from "alchemy"
import * as Output from "alchemy/Output"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { Config, Effect } from "effect"
import ApiLive, { Api } from "@tutor/api/worker"
import { Failures } from "@tutor/api/resources"
import { siteHost } from "@tutor/api/site"
import { API_ROUTES } from "@tutor/web/forward"

/**
 * Stages: `dev` (shared development) and `pr-<n>` (one per pull request, destroyed when it closes),
 * chosen with `--stage`. Nothing here deploys until someone runs `alchemy deploy` signed in to Cloudflare.
 *
 * Inputs: TUTOR_DOMAIN (a zone on the account) and ALERT_EMAIL. Everything else is a resource or comes from one:
 * the account from the signed-in profile, the site's hostname and mail sender from the domain and stage. The API Worker
 * declares the rest with its code: the signing keys, the Turnstile widget, D1 with read replicas, the analytics and
 * notification queues with their dead-letter queues, and the bucket the analytics facts go to.
 */
export default Alchemy.Stack(
  "SocraticTutor",
  {
    providers: Cloudflare.providers(),
    // Its own state store: the account's default `alchemy-state-store` is shared with stacks on older Alchemy
    // releases (state store v7), and this release needs v9, so upgrading the shared one would break theirs.
    state: Cloudflare.state({ workerName: "socratic-tutor-state" })
  },
  Effect.gen(function* () {
    const api = yield* Api
    const failures = yield* Failures
    const alertEmail = yield* Config.String("ALERT_EMAIL")
    const domain = yield* Config.String("TUTOR_DOMAIN")
    const stage = yield* Alchemy.Stage
    const host = siteHost(domain, stage)
    // The account the signed-in profile deploys into; the log alert's query has to name it.
    const { accountId } = yield* yield* Cloudflare.CloudflareEnvironment

    // The zone must already be on the account; it is read, never changed. The site's hostname is onboarded for
    // Email Sending, so Cloudflare adds the sending records (SPF, DKIM, bounce MX) to the zone.
    const zone = Cloudflare.Zone.Zone.lookup({ name: domain })
    yield* Cloudflare.Email.SendingSubdomain("SignInMail", { zoneId: zone.zoneId, name: host })

    // Both alerts for cron and dead-letter failures (owner, Dec 16): the emailed one counts failure lines in
    // Workers Logs; the Analytics Engine count backs it for when logs are sampled. Each failure writes both. Every
    // stage's logs are in the one dataset, so the query names this stage's Worker.
    yield* Cloudflare.Alerting.CustomAlert("FailureLogs", {
      query: Output.interpolate`SELECT count() AS value FROM logs.workersLogs
              WHERE accountTag = '${accountId}' AND scriptName = '${api.workerName}'
              AND level = 'error' AND message LIKE '%"event":"failure"%'`,
      trigger: { type: "threshold", operator: ">", value: 0, window: "5m" },
      every: "5m",
      mechanisms: { email: [{ id: alertEmail }] }
    })

    // The second alert counts the Failures dataset's data points. The alerts' SQL API names Analytics Engine
    // datasets `events.analyticsEngine."<dataset>"`, needs the account scope, and has no `_sample_interval` column;
    // count() is enough for a "> 0" trigger, since sampling only thins out high volumes.
    yield* Cloudflare.Alerting.CustomAlert("FailureCount", {
      query: `SELECT count() AS value FROM events.analyticsEngine."${failures.dataset}" WHERE accountTag = '${accountId}'`,
      trigger: { type: "threshold", operator: ">", value: 0, window: "5m" },
      every: "5m",
      mechanisms: { email: [{ id: alertEmail }] }
    })

    // The Effect UI app. Its own Worker serves the build and forwards /api to the API Worker by service binding.
    const web = yield* Cloudflare.Website.EffectUI("Web", {
      rootDir: new URL("../web", import.meta.url).pathname,
      main: "src/forward.ts",
      // The site's custom domain; Cloudflare adds its DNS record and certificate. It is the origin the API checks.
      domain: host,
      env: { API: api },
      // A single-page app answers unknown paths with its shell before the Worker runs, so the API's paths
      // (the list forward.ts routes by) go to the Worker first.
      assets: { runWorkerFirst: API_ROUTES }
    })

    return { url: web.url, api: api.url }
    // @effect-diagnostics-next-line strictEffectProvide:off -- the stack's entry point
  }).pipe(Effect.provide(ApiLive))
)
