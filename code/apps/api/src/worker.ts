import * as Alchemy from "alchemy"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { CloudflareD1 } from "@alchemy.run/better-auth/CloudflareD1"
import { RuntimeContext } from "alchemy/RuntimeContext"
import { Config, Effect, identity, Layer, Logger } from "effect"
import { Digest, Mac, SecureRandom } from "effect/crypto"
import { FetchHttpClient, HttpRouter } from "effect/http"
import { storeFromStub } from "@tutor/learner-store"
import LearnerLive, { Learner } from "@tutor/learner-store/Learner.do"
import { AppRoutes } from "./app.ts"
import { makeWebAccounts } from "./auth/betterAuth.ts"
import { CsrfService } from "./auth/csrf.ts"
import { GlobalDatabase } from "./auth/d1Session.ts"
import { OAuthPlatform, OAuthServer } from "./auth/oauthServer.ts"
import { TurnstileVerifier } from "./auth/turnstile.ts"
import { WorkerConfig } from "./config.ts"
import { inspectLocally } from "./dev.ts"
import { ErrorReporterLive, FailureCounter } from "./errorReporter.ts"
import { Mailer } from "./mail.ts"
import OAuthStoreLive, { NOTIFICATIONS_STORE_NAME, OAUTH_STORE_NAME, OAuthStore } from "./OAuthStore.do.ts"
import { AnalyticsConsumer, analyticsSinkR2, FactFiles } from "./queues/analytics.ts"
import { McpEventWebhook, notificationRouter, NotificationsConsumer, NotificationStore } from "./queues/notifications.ts"
import {
  AnalyticsBucket,
  AnalyticsDeadLetters,
  AnalyticsQueue,
  Failures,
  GlobalDb,
  NotificationsDeadLetters,
  NotificationsQueue
} from "./resources.ts"
import { EdgeLimiter, Learners, WebAccounts } from "./services.ts"
import { mailFrom, siteHost, siteOrigin } from "./site.ts"
import { LearnerCredentials, learnerContactsOver, TokenEdgeVerifier, TokenKeyRing } from "./v3Bridge.ts"

/** The API Worker: MCP at /mcp, OAuth, sign-in, the web API. It hosts the Learner and OAuthStore Durable Objects. */
export class Api extends Cloudflare.Worker<Api, {}, Learner | OAuthStore>()("Api") {}

const CryptoLive = Layer.mergeAll(Mac.layerWebCrypto, Digest.layerWebCrypto).pipe(
  Layer.provideMerge(SecureRandom.layerWebCrypto)
)

export default Api.make(
  {
    main: import.meta.url,
    compatibility: { flags: ["nodejs_compat", "global_fetch_strictly_public"], date: "2026-11-17" },
    observability: { enabled: true, logs: { enabled: true, invocationLogs: true } }
  },
  Effect.gen(function*() {
    // The one input is TUTOR_DOMAIN, a zone on the account. The site's address and the mail sender come from it and
    // the stage (see site.ts); the stack gives the web Worker that hostname and onboards it for Email Sending.
    const domain = yield* Config.String("TUTOR_DOMAIN")
    const stage = yield* Alchemy.Stage
    const inspect = yield* Config.Boolean("EFFECT_DEVTOOLS").pipe(Config.withDefault(false))

    const learners = yield* Learner
    const stores = yield* OAuthStore
    const database = yield* Cloudflare.D1.QueryDatabase(GlobalDb)
    const failures = yield* Cloudflare.AnalyticsEngine.WriteDataset(Failures)
    const bucket = yield* Cloudflare.R2.WriteBucket(yield* AnalyticsBucket)
    const edge = yield* Cloudflare.RateLimit("EDGE_LIMIT", { namespaceId: 1001, simple: { limit: 120, period: 60 } })

    // Secrets Alchemy owns and keeps in its state. Yielding a resource's attribute binds it to the Worker and gives back
    // an accessor, which has a value only in the running Worker.
    const turnstile = yield* Cloudflare.Turnstile.Widget("SignInCheck", { domains: [siteHost(domain, stage)], mode: "managed" })
    const secrets = {
      consentSecret: yield* (yield* Alchemy.Random("ConsentSecret")).text,
      tokenEdgeKey: yield* (yield* Alchemy.Random("TokenEdgeKey")).text,
      analyticsKey: yield* (yield* Alchemy.Random("AnalyticsKey")).text,
      turnstileSiteKey: yield* turnstile.sitekey,
      turnstileSecret: yield* turnstile.secret
    }

    // Mail goes through Cloudflare Email Sending. The binding only lets the Worker send from the derived sender; any
    // recipient needs the Workers Paid plan.
    const sender = mailFrom(domain, stage)
    const mail = yield* Cloudflare.Email.Send(
      yield* Cloudflare.Email.SendEmail("MAIL", { allowedSenderAddresses: [sender] })
    )
    const mailer = Mailer.make(sender, (message) => Effect.provide(mail.send(message), RuntimeContext.phantom))
    const accounts = yield* makeWebAccounts(siteOrigin(domain, stage), mailer)

    const DatabaseLive = Layer.effect(GlobalDatabase, database.raw)
    const BindingsLive = Layer.mergeAll(
      DatabaseLive,
      Layer.unwrap(Effect.map(database.raw, learnerContactsOver)),
      Layer.effect(FailureCounter, failures.raw),
      Layer.succeed(Mailer, mailer),
      Layer.succeed(WebAccounts, accounts),
      Layer.succeed(Learners, {
        store: (principal) => storeFromStub(learners.getByName(principal.learnerId), principal),
        live: (learnerId, request) => Effect.orDie(learners.getByName(learnerId).fetch(request))
      }),
      Layer.succeed(EdgeLimiter, {
        allow: (key) =>
          edge.limit({ key }).pipe(
            Effect.map(({ success }) => success),
            // The learner's object has limits of its own, so a limiter that's down lets the call through.
            Effect.catch((error) => Effect.as(Effect.logWarning("The edge limiter failed", error), true)),
            Effect.provide(RuntimeContext.phantom)
          )
      }),
      Layer.succeed(OAuthPlatform, {
        kv: stores.getByName(OAUTH_STORE_NAME),
        // SAFETY: both types are workerd's ExecutionContext. Alchemy's imports it, and the library's is the global one,
        // which this project's DOM types make look different.
        execution: Effect.map(Cloudflare.WorkerExecutionContext, (event) => event.raw as unknown as ExecutionContext)
      }),
      Layer.succeed(NotificationStore, stores.getByName(NOTIFICATIONS_STORE_NAME)),
      Layer.succeed(FactFiles, {
        put: (path, contents) =>
          bucket.put(path, contents, { httpMetadata: { contentType: "application/x-ndjson" } }).pipe(
            Effect.asVoid,
            Effect.provide(RuntimeContext.phantom)
          )
      })
    ).pipe(Layer.provide(RuntimeContext.phantom))

    const ServicesLive = Layer.mergeAll(
      ErrorReporterLive,
      OAuthServer.layer,
      CsrfService.layer,
      TurnstileVerifier.layer,
      TokenEdgeVerifier.layer.pipe(
        Layer.provide(Layer.effect(TokenKeyRing, Effect.flatMap(WorkerConfig, ({ tokenEdgeKey }) =>
          TokenKeyRing.make(1, [[1, tokenEdgeKey]]))))
      ),
      LearnerCredentials.layerRefuseAll,
      analyticsSinkR2,
      notificationRouter.pipe(Layer.provide(McpEventWebhook.layer))
    ).pipe(
      Layer.provideMerge(BindingsLive),
      Layer.provideMerge(WorkerConfig.layerBindings({ domain, stage }, secrets)),
      Layer.provideMerge(CryptoLive),
      Layer.provideMerge(FetchHttpClient.layer),
      Layer.provideMerge(Logger.layer([Logger.consoleJson]))
    )

    // A deploy runs this function too, to see what the Worker binds. Only the running Worker has values behind those
    // bindings, so only it builds the services, once per isolate.
    const services = (yield* Alchemy.ALCHEMY_PHASE) === "runtime" ? yield* Layer.build(ServicesLive) : undefined
    const running = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      services === undefined
        ? Effect.die(new Error("Only the running Worker handles events"))
        : effect.pipe(Effect.withErrorReporting, inspect ? inspectLocally : identity, Effect.provide(services))

    yield* Cloudflare.Queues.consumeQueueMessages<unknown>(
      yield* AnalyticsQueue,
      { batchSize: 100, maxWaitTime: "30 seconds", maxRetries: 5, retryDelay: "30 seconds", deadLetterQueue: yield* AnalyticsDeadLetters },
      (messages) => running(AnalyticsConsumer(messages))
    )
    yield* Cloudflare.Queues.consumeQueueMessages<unknown>(
      yield* NotificationsQueue,
      { batchSize: 10, maxWaitTime: "5 seconds", maxRetries: 5, retryDelay: "1 minute", deadLetterQueue: yield* NotificationsDeadLetters },
      (messages) => running(NotificationsConsumer(messages))
    )

    const app = services === undefined
      ? Effect.die(new Error("Only the running Worker handles requests"))
      : running(yield* HttpRouter.toHttpEffect(AppRoutes).pipe(Effect.provide(services)))
    return { fetch: app }
  }).pipe(
    Effect.provide(Layer.mergeAll(
      LearnerLive,
      OAuthStoreLive,
      CloudflareD1(GlobalDb),
      Cloudflare.D1.QueryDatabaseBinding,
      Cloudflare.AnalyticsEngine.WriteDatasetBinding,
      Cloudflare.Email.SendBinding,
      Cloudflare.R2.WriteBucketBinding,
      Cloudflare.Queues.EventSourceLive,
      Cloudflare.RateLimitBinding
    ))
  )
)
