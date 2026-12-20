import * as Alchemy from "alchemy"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { CloudflareD1 } from "@alchemy.run/better-auth/CloudflareD1"
import { RuntimeContext } from "alchemy/RuntimeContext"
import { Config, Effect, identity, Layer, Logger } from "effect"
import { Digest, Mac, SecureRandom } from "effect/crypto"
import { FetchHttpClient, HttpRouter } from "effect/http"
import { AnalyticsSinkError } from "@tutor/core"
import { accountClientFromStub, boardClientFromStub, learnerClientFromStub } from "@tutor/learner-store"
import LearnerLive, { Learner } from "@tutor/learner-store/Learner.do"
import { AppRoutes } from "./app.ts"
import { makeWebAccounts } from "./auth/betterAuth.ts"
import { inWorker } from "./bindings.ts"
import { CsrfService } from "./auth/csrf.ts"
import { GlobalDatabase } from "./auth/d1Session.ts"
import { OAuthPlatform, OAuthServer } from "./auth/oauthServer.ts"
import { StepUpGuard, WebSessions } from "./auth/stepUp.ts"
import { TokenVerifierLive } from "./auth/tokenKeys.ts"
import { TurnstileVerifier } from "./auth/turnstile.ts"
import { LearnerAccounts } from "./background/deleteAccount.ts"
import { deployedSettings, WorkerConfig } from "./config.ts"
import { learnerContactsOver } from "./contacts.ts"
import { inspectLocally } from "./dev.ts"
import { ErrorReporterLive, FailureCounter } from "./errorReporter.ts"
import { Mailer, UnsubscribeTokens } from "./mail.ts"
import OAuthStoreLive, { NOTIFICATIONS_STORE_NAME, OAUTH_STORE_NAME, OAuthStore } from "./OAuthStore.do.ts"
import { AnalyticsConsumer, analyticsSinkR2, FactFiles } from "./queues/analytics.ts"
import { DeadLetterConsumer } from "./queues/deadLetters.ts"
import {
  McpEventWebhook,
  notificationRouter,
  NotificationsConsumer,
  NotificationStore
} from "./queues/notifications.ts"
import { OutboxQueues } from "./queues/outbox.ts"
import {
  AnalyticsBucket,
  AnalyticsDeadLetters,
  AnalyticsQueue,
  BillingDb,
  CatalogueDb,
  CorpusBucket,
  Failures,
  GlobalDb,
  NotificationsDeadLetters,
  NotificationsQueue,
  ProtectedWorker
} from "./resources.ts"
import {
  AgentLive,
  AgentSettingsLive,
  billingOver,
  catalogueOver,
  directoryOver,
  EdgeLimiter,
  type LearnerAddress,
  LearnerBoards,
  Learners,
  WebAccounts
} from "./services.ts"
import { mailFrom, siteHost, siteOrigin } from "./site.ts"
import { AccountAccessLive, signInRecordsOver, sourceUploadsOver, webSessionsOver } from "./workflows/bindings.ts"
import { CorpusIngestStarter } from "./workflows/corpusIngestWorkflow.ts"
import { registerBackground } from "./workflows/register.ts"

/** The API Worker: MCP at /mcp, OAuth, sign-in, the web API. It hosts the Learner and OAuthStore Durable Objects. */
export class Api extends Cloudflare.Worker<Api, {}, Learner | OAuthStore>()("Api") {}

const CryptoLive = Layer.mergeAll(Mac.layerWebCrypto, Digest.layerWebCrypto).pipe(
  Layer.provideMerge(SecureRandom.layerWebCrypto)
)

/** Each version's key has a name of its own, so a rotation makes a new one and leaves the one before it in place. */
const tokenKey = Effect.fnUntraced(function* (version: number) {
  return yield* (yield* Alchemy.Random(version === 1 ? "TokenEdgeKey" : `TokenEdgeKeyV${version}`)).text
})

export default Api.make(
  Effect.gen(function* () {
    const analyticsKey = yield* Alchemy.Random("AnalyticsKey")
    const keyEncryptionKey = yield* Alchemy.Random("KeyEncryptionKey")
    return {
      main: import.meta.url,
      compatibility: { flags: ["nodejs_compat", "global_fetch_strictly_public"], date: "2026-11-17" },
      observability: { enabled: true, logs: { enabled: true, invocationLogs: true } },
      // The learner's object reads these itself, by name: the key its facts' pseudonym is signed with, the key its
      // learners' secrets are sealed under, and which scheduler it runs. The hosted tutor reads the model settings.
      env: {
        ANALYTICS_KEY: analyticsKey.text,
        KEY_ENCRYPTION_KEY: keyEncryptionKey.text,
        ...(yield* deployedSettings)
      }
    }
  }),
  Effect.gen(function* () {
    // The one input is TUTOR_DOMAIN, a zone on the account. The site's address and the mail sender come from it and
    // the stage (see site.ts); the stack gives the web Worker that hostname and onboards it for Email Sending.
    const domain = yield* Config.String("TUTOR_DOMAIN")
    const stage = yield* Alchemy.Stage
    // Raise this by one to rotate the key that signs personal tokens. The version before keeps working until the next.
    const keyVersion = yield* Config.Int("TOKEN_EDGE_KEY_VERSION").pipe(Config.withDefault(1))
    const inspect = yield* Config.Boolean("EFFECT_DEVTOOLS").pipe(Config.withDefault(false))

    const learners = yield* Learner
    const stores = yield* OAuthStore
    const database = yield* Cloudflare.D1.QueryDatabase(GlobalDb)
    const failures = yield* Cloudflare.AnalyticsEngine.WriteDataset(Failures)
    const bucket = yield* Cloudflare.R2.WriteBucket(yield* AnalyticsBucket)
    const catalogue = yield* Cloudflare.D1.QueryDatabase(CatalogueDb)
    const billing = yield* Cloudflare.D1.QueryDatabase(BillingDb)
    const uploads = yield* Cloudflare.R2.ReadWriteBucket(yield* CorpusBucket)
    const edge = yield* Cloudflare.RateLimit("EDGE_LIMIT", { namespaceId: 1001, simple: { limit: 120, period: 60 } })
    const signInMail = yield* Cloudflare.RateLimit("SIGN_IN_MAIL_LIMIT", {
      namespaceId: 1002,
      simple: { limit: 5, period: 60 }
    })

    // Secrets Alchemy owns and keeps in its state. Yielding a resource's attribute binds it to the Worker and gives back
    // an accessor, which has a value only in the running Worker.
    const turnstile = yield* Cloudflare.Turnstile.Widget("SignInCheck", {
      domains: [siteHost(domain, stage)],
      mode: "managed"
    })
    const secrets = {
      consentSecret: yield* (yield* Alchemy.Random("ConsentSecret")).text,
      tokenEdgeKey: yield* tokenKey(keyVersion),
      tokenEdgeKeyVersion: Effect.succeed(keyVersion),
      previousTokenEdgeKey: keyVersion > 1 ? Effect.asSome(yield* tokenKey(keyVersion - 1)) : Effect.succeedNone,
      turnstileSiteKey: yield* turnstile.sitekey,
      turnstileSecret: yield* turnstile.secret
    }
    // Signs the one-click links that turn reminders off.
    const unsubscribeSecret = yield* (yield* Alchemy.Random("UnsubscribeSecret")).text

    // Mail goes through Cloudflare Email Sending. The binding only lets the Worker send from the derived sender; any
    // recipient needs the Workers Paid plan.
    const sender = mailFrom(domain, stage)
    const mail = yield* Cloudflare.Email.Send(
      yield* Cloudflare.Email.SendEmail("MAIL", { allowedSenderAddresses: [sender] })
    )
    const mailer = Mailer.make(sender, (message) => inWorker(mail.send(message)))
    const accounts = yield* makeWebAccounts(siteOrigin(domain, stage), mailer)

    const stubOf = ({ jurisdiction, learnerId }: LearnerAddress) =>
      (jurisdiction === "e" ? learners.jurisdiction("eu") : learners).getByName(learnerId)

    const within = (limiter: typeof edge) => (key: string) =>
      limiter.limit({ key }).pipe(
        Effect.map(({ success }) => success),
        // A learner's object has limits of its own and sign-in has its check, so a limiter that's down lets the call by.
        Effect.catch((error) => Effect.as(Effect.logWarning("The edge limiter failed", error), true)),
        inWorker
      )

    const BindingsLive = Layer.mergeAll(
      Layer.effect(GlobalDatabase, database.raw),
      Layer.unwrap(Effect.map(database.raw, learnerContactsOver)),
      Layer.effect(FailureCounter, failures.raw),
      Layer.succeed(Mailer, mailer),
      Layer.succeed(WebAccounts, accounts),
      Layer.succeed(Learners, {
        object: (learner) => learnerClientFromStub(stubOf(learner)),
        live: (learner, request) => Effect.orDie(stubOf(learner).fetch(request))
      }),
      Layer.succeed(LearnerBoards, { object: (learner) => boardClientFromStub(stubOf(learner)) }),
      Layer.succeed(LearnerAccounts, { object: (learner) => accountClientFromStub(stubOf(learner)) }),
      Layer.unwrap(
        Effect.map(database.raw, (db) =>
          Layer.mergeAll(directoryOver(db), signInRecordsOver(db), Layer.succeed(WebSessions, webSessionsOver(db)))
        )
      ),
      Layer.unwrap(Effect.map(catalogue.raw, catalogueOver)),
      sourceUploadsOver(inWorker(uploads.raw)),
      Layer.unwrap(Effect.map(unsubscribeSecret, UnsubscribeTokens.layer)),
      Layer.succeed(EdgeLimiter, { allow: within(edge), allowMail: within(signInMail) }),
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
            Effect.mapError((cause) => new AnalyticsSinkError({ cause })),
            inWorker
          )
      })
    ).pipe(Layer.provide(RuntimeContext.phantom))

    // Billing reads the directory, so a deleted learner's late Stripe events change nothing; the hosted tutor reads it.
    const BillingLive = Layer.unwrap(Effect.map(billing.raw, billingOver)).pipe(Layer.provide(RuntimeContext.phantom))
    const ServicesLive = Layer.mergeAll(
      ErrorReporterLive,
      OAuthServer.layer,
      CsrfService.layer,
      TurnstileVerifier.layer,
      TokenVerifierLive,
      analyticsSinkR2,
      notificationRouter.pipe(Layer.provide(McpEventWebhook.layer)),
      AccountAccessLive,
      AgentLive,
      AgentSettingsLive,
      StepUpGuard.layer
    ).pipe(
      Layer.provideMerge(BillingLive),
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

    // The hourly sweep and the durable workflows: account deletion and corpus ingest, which an upload starts.
    const { starter } = yield* registerBackground(services)

    yield* Cloudflare.Queues.consumeQueueMessages<unknown>(
      yield* AnalyticsQueue,
      {
        batchSize: 100,
        maxWaitTime: "30 seconds",
        maxRetries: 5,
        retryDelay: "30 seconds",
        deadLetterQueue: yield* AnalyticsDeadLetters
      },
      (messages) => running(AnalyticsConsumer(messages))
    )
    yield* Cloudflare.Queues.consumeQueueMessages<unknown>(
      yield* NotificationsQueue,
      {
        batchSize: 10,
        maxWaitTime: "5 seconds",
        maxRetries: 5,
        retryDelay: "1 minute",
        deadLetterQueue: yield* NotificationsDeadLetters
      },
      (messages) => running(NotificationsConsumer(messages))
    )
    yield* Cloudflare.Queues.consumeQueueMessages<unknown>(yield* AnalyticsDeadLetters, (messages) =>
      running(DeadLetterConsumer("AnalyticsDeadLetters", messages))
    )
    yield* Cloudflare.Queues.consumeQueueMessages<unknown>(yield* NotificationsDeadLetters, (messages) =>
      running(DeadLetterConsumer("NotificationsDeadLetters", messages))
    )

    const app =
      services === undefined
        ? Effect.die(new Error("Only the running Worker handles requests"))
        : running(
            yield* HttpRouter.toHttpEffect(AppRoutes).pipe(
              Effect.provideService(CorpusIngestStarter, starter),
              Effect.provide(services)
            )
          )
    return { fetch: app }
  }).pipe(
    // @effect-diagnostics-next-line strictEffectProvide:off -- the Worker's entry point
    Effect.provide(
      Layer.mergeAll(
        LearnerLive.pipe(Layer.provide(OutboxQueues)),
        OAuthStoreLive,
        CloudflareD1(GlobalDb),
        Cloudflare.D1.QueryDatabaseBinding,
        Cloudflare.AnalyticsEngine.WriteDatasetBinding,
        Cloudflare.Email.SendBinding,
        Cloudflare.R2.WriteBucketBinding,
        Cloudflare.R2.ReadWriteBucketBinding,
        Cloudflare.Workers.CronEventSourceLive,
        Cloudflare.Queues.EventSourceLive,
        Cloudflare.RateLimitBinding
      )
    ),
    // What the program declares sets its own policy, so the Worker's stays with the Worker.
    Effect.provideService(Alchemy.RemovalPolicy.RemovalPolicy, "destroy")
  )
).pipe(Layer.provide(ProtectedWorker))
