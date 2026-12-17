import * as Alchemy from "alchemy"
import * as Cloudflare from "@alchemy.run/cloudflare"
import { BetterAuth } from "@alchemy.run/better-auth"
import { CloudflareD1 } from "@alchemy.run/better-auth/CloudflareD1"
import { magicLink } from "better-auth/plugins"
import { Config, Effect, Exit, Layer, ManagedRuntime, Redacted } from "effect"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as D1Client from "@effect/sql-d1/D1Client"
import { TokenStore } from "@tutor/auth"
import type { LearnerStore, Principal } from "@tutor/core"
import { legacyFromStub, storeFromStub } from "@tutor/learner-store"
import LearnerLive, { Learner } from "@tutor/learner-store/Learner.do"
import { type ApiDeps, makeApi } from "./app.ts"
import { type MailSender, sendMagicLinkEmail } from "./mail.ts"
import { makeStatelessLane } from "./mcpLane.ts"
import { isLocalHost, mailFrom, siteHost, siteOrigin } from "./site.ts"
import { Failures, GlobalDb } from "./resources.ts"
import OAuthStoreLive, { OAUTH_STORE_NAME, OAuthStore } from "./OAuthStore.do.ts"
import { type KvBackend, kvNamespace } from "./oauthStore.ts"

/** The API Worker: MCP at /mcp, OAuth, sign-in. It hosts the Learner and OAuthStore Durable Objects. */
export class Api extends Cloudflare.Worker<Api, {}, Learner | OAuthStore>()("Api") {}

/** Set on the first request: the Analytics Engine dataset that counts failures. */
let failureSink: { writeDataPoint(point: { indexes?: string[]; blobs?: string[]; doubles?: number[] }): void } | undefined

/** Set on the first request: the `send_email` binding for sign-in mail. */
let mailSender: MailSender | undefined

/** Set on the first request: the secrets Alchemy owns, read through their bindings. */
let secrets: { consent: string; turnstileSiteKey: string; turnstileSecret: string } | undefined

/**
 * Each failure is recorded twice (the owner chose both alerts): one JSON line in Workers Logs for the log alert,
 * and one Analytics Engine data point for the alert that counts them.
 */
export const logFailure = (kind: string, detail: Record<string, unknown>) => {
  console.error(JSON.stringify({ level: "error", event: "failure", kind, ...detail }))
  try {
    failureSink?.writeDataPoint({ indexes: [kind], blobs: [kind], doubles: [1] })
  } catch {
    // The log line above still carries the failure.
  }
}

export default Api.make(
  {
    main: import.meta.url,
    compatibility: { flags: ["nodejs_compat", "global_fetch_strictly_public"], date: "2026-11-17" },
    observability: { enabled: true, logs: { enabled: true, invocationLogs: true } }
  },
  Effect.gen(function*() {
    const learners = yield* Learner
    const oauthStores = yield* OAuthStore
    const db = yield* Cloudflare.D1.QueryDatabase(GlobalDb)
    const failures = yield* Cloudflare.AnalyticsEngine.WriteDataset(Failures)
    const edge = yield* Cloudflare.RateLimit("EDGE_LIMIT", { namespaceId: 1001, simple: { limit: 120, period: 60 } })

    // The one input is TUTOR_DOMAIN, a zone on the account. The site's address and the mail sender come from it and
    // the stage (see site.ts); the stack gives the web Worker that hostname and onboards it for Email Sending.
    const domain = yield* Config.String("TUTOR_DOMAIN")
    const stage = yield* Alchemy.Stage
    const origin = siteOrigin(domain, stage)
    const sender = mailFrom(domain, stage)

    // Secrets Alchemy owns: a random consent key kept in state, and a Turnstile widget for the sign-in page.
    // Yielding a resource attribute here binds it to the Worker and gives back an accessor for the running Worker.
    const consentSecretValue = yield* (yield* Alchemy.Random("ConsentSecret")).text
    const turnstile = yield* Cloudflare.Turnstile.Widget("SignInCheck", { domains: [siteHost(domain, stage)], mode: "managed" })
    const turnstileSiteKeyValue = yield* turnstile.sitekey
    const turnstileSecretValue = yield* turnstile.secret

    // Sign-in mail goes through Cloudflare Email Sending. The binding only lets the Worker send from the derived
    // sender; any recipient needs the Workers Paid plan.
    const mail = yield* Cloudflare.Email.Send(
      yield* Cloudflare.Email.SendEmail("MAIL", { allowedSenderAddresses: [sender] })
    )
    const sendEmail = async (to: string, url: string) => {
      if (!mailSender) throw new Error("Email binding not ready")
      await sendMagicLinkEmail(mailSender, sender, to, url, (detail) => logFailure("magic_link_email", detail))
    }

    const auth = yield* BetterAuth({
      basePath: "/auth",
      baseURL: origin,
      advanced: { useSecureCookies: true, cookiePrefix: "__Host-tutor" },
      plugins: [magicLink({ expiresIn: 600, disableSignUp: false, sendMagicLink: ({ email, url }) => sendEmail(email, url) })]
    })

    const api = makeApi({ origin })
    const lane = makeStatelessLane()
    let tokenRuntime: ManagedRuntime.ManagedRuntime<TokenStore, unknown> | undefined

    return {
      fetch: Effect.gen(function*() {
        const services = yield* Effect.context<any>()
        const run = <A, E>(effect: Effect.Effect<A, E, any>) => Effect.runPromiseWith(services)(effect)
        /** Runs an Effect that needs this Worker's runtime from inside the MCP server's own runtime, keeping typed failures. */
        const bridge = <A, E>(effect: Effect.Effect<A, E, any>): Effect.Effect<A, E> =>
          Effect.flatMap(Effect.promise(() => Effect.runPromiseExitWith(services)(effect)), (exit) =>
            Exit.isSuccess(exit) ? Effect.succeed(exit.value) : Effect.failCause(exit.cause))

        if (!failureSink) failureSink = yield* failures.raw
        if (!mailSender) mailSender = (yield* mail.raw) as unknown as MailSender
        if (!secrets) {
          secrets = {
            consent: Redacted.value(yield* consentSecretValue),
            turnstileSiteKey: yield* turnstileSiteKeyValue,
            turnstileSecret: Redacted.value(yield* turnstileSecretValue)
          }
        }
        const { consent, turnstileSiteKey, turnstileSecret } = secrets
        if (!tokenRuntime) {
          const raw = yield* db.raw
          tokenRuntime = ManagedRuntime.make(TokenStore.layer.pipe(Layer.provide(D1Client.layer({ db: raw as any }))))
        }
        const tokens = <A>(f: (s: TokenStore["Service"]) => Effect.Effect<A, unknown>) =>
          tokenRuntime!.runPromise(Effect.gen(function*() { return yield* f(yield* TokenStore) }))

        const execution = yield* Cloudflare.WorkerExecutionContext
        const env = yield* execution.env
        const request = yield* HttpServerRequest.toWeb(yield* HttpServerRequest.HttpServerRequest)

        const currentUser = async (r: Request) => {
          const session = await run(auth.getSession(r.headers)).catch(() => null)
          return session ? { id: session.user.id, email: session.user.email } : null
        }

        const deps: ApiDeps = {
          authenticatePersonal: (token) => tokens((s) => s.authenticate(token)),
          timeZoneOf: (id) => tokens((s) => s.timeZoneOf(id)),
          storeFor: (principal: Principal): LearnerStore["Service"] => {
            const store = storeFromStub(learners.getByName(principal.learnerId) as any, principal)
            return { call: (contract, input) => bridge(store.call(contract, input)) } as LearnerStore["Service"]
          },
          stateless: lane.handle,
          // The router has checked the token; the principal goes to the learner's object, which keeps the session.
          legacy: (r, principal) => run(legacyFromStub(learners.getByName(principal.learnerId) as any, principal, r)),
          currentUser,
          ensureAccount: (user) => tokens((s) => s.ensureAccount(user)),
          // The upgrade goes to the object's own fetch on the raw stub, so its 101 keeps the socket.
          live: (learnerId, r) => (learners.getByName(learnerId) as any).raw.fetch(r),
          sendMagicLink: async (r, email, callbackPath) => {
            await run(auth.api.signInMagicLink({ body: { email, callbackURL: callbackPath }, headers: r.headers }))
          },
          authRoutes: (r) =>
            run(Effect.map(Effect.provideService(auth.fetch, HttpServerRequest.HttpServerRequest, HttpServerRequest.fromWeb(r)), (res) =>
              HttpServerResponse.toWeb(res))),
          // The check runs on the real site; a local `alchemy dev` page skips it, since it can't pass there.
          ...(isLocalHost(new URL(request.url).hostname)
            ? {}
            : {
              turnstileSiteKey,
              verifyTurnstile: async (token: string, ip: string | null) => {
                const body = new FormData()
                body.set("secret", turnstileSecret)
                body.set("response", token)
                if (ip) body.set("remoteip", ip)
                const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body })
                return ((await res.json()) as { success?: boolean }).success === true
              }
            }),
          edgeLimit: async (key) => (await run(edge.limit({ key }))).success,
          consentSecret: consent
        }

        // The OAuth library reads env.OAUTH_KV; it gets the Durable Object store in KV's shape.
        const store = oauthStores.getByName(OAUTH_STORE_NAME) as any
        const backend: KvBackend = {
          get: (key) => run(store.get(key)),
          getWithMetadata: (key) => run(store.getWithMetadata(key)),
          put: (key, value, options) => run(store.put(key, value, options)),
          delete: (key) => run(store.delete(key)),
          list: (options) => run(store.list(options))
        }
        const oauthEnv = { ...(env as Record<string, unknown>), OAUTH_KV: kvNamespace(backend) }
        const response = yield* Effect.promise(() => api.fetch(request, oauthEnv, execution.raw as any, deps))
        // A 101 carries the live socket, which a rebuilt response would lose, so it goes back as it is.
        if (response.status === 101) return HttpServerResponse.setBody(HttpServerResponse.empty({ status: 101 }), HttpBody.raw(response))
        return HttpServerResponse.fromWeb(response)
      })
    }
  }).pipe(
    Effect.provide(Layer.mergeAll(
      LearnerLive as any,
      OAuthStoreLive as any,
      CloudflareD1(GlobalDb),
      Cloudflare.D1.QueryDatabaseBinding,
      Cloudflare.AnalyticsEngine.WriteDatasetBinding,
      Cloudflare.Email.SendBinding,
      Cloudflare.RateLimitBinding
    ))
  ) as any
)
