import {
  AuthorizationError,
  CimdFetchError,
  insufficientScope,
  OAuthAuthorizationServer,
  type OAuthHelpers,
  type OAuthResourceAuth,
  OAuthResourceServer
} from "@cloudflare/workers-oauth-provider"
import { Context, Data, Effect, ErrorReporter, Layer, Option, Schema } from "effect"
import { Headers, HttpServerRequest, HttpServerResponse } from "effect/http"
import { SCOPES } from "@tutor/capability"
import { isPersonalToken } from "@tutor/auth"
import { Jurisdiction, Principal, type Scope } from "@tutor/core"
import { LearnerId, TokenId } from "@tutor/domain"
import { WorkerConfig } from "../config.ts"
import { type KvBackend, kvNamespace } from "../oauthStore.ts"
import { siteOrigin } from "../site.ts"
import type { ConsentFacts } from "../pages.ts"
import { agentsOfGrants, type ConnectedAgent, grantBook, type GrantView, hostOf } from "./grants.ts"

/**
 * Scopes OAuth grants, and the only ones it advertises. `tutor:manage` would need a fresh sign-in of its own, which the
 * consent page can't ask for yet, so an app that needs it is refused instead of sent round to ask again.
 */
export const GRANTABLE: ReadonlyArray<Scope> = ["tutor:read", "tutor:write"]
export const isGrantable = (scope: string): scope is Scope => GRANTABLE.some((s) => s === scope)

/** What a grant remembers about the learner, so checking a token needs no account lookup. */
export const GrantProps = Schema.Struct({
  learnerId: LearnerId,
  jurisdiction: Jurisdiction,
  agent: Principal.fields.agent
})
export type GrantProps = typeof GrantProps.Type

/** A consent step the learner or their app has to fix. `redirectTo` sends the error back to the app. */
export class ConsentRefused extends Schema.TaggedError<ConsentRefused, { readonly brand: unique symbol }>()(
  "ConsentRefused",
  {
    reason: Schema.String,
    redirectTo: Schema.Option(Schema.String)
  }
) {
  readonly [ErrorReporter.ignore] = true
}

/** A rejection the OAuth library doesn't document, so nobody can act on it. */
class UnexpectedOAuthError extends Schema.TaggedError<UnexpectedOAuthError, { readonly brand: unique symbol }>()(
  "UnexpectedOAuthError",
  { cause: Schema.Defect() }
) {}

const consentFailure = (error: unknown) => {
  if (error instanceof AuthorizationError) {
    return new ConsentRefused({ reason: error.description, redirectTo: Option.fromNullishOr(error.redirectTo) })
  }
  return error instanceof CimdFetchError
    ? new ConsentRefused({ reason: "This app could not be verified.", redirectTo: Option.none() })
    : new UnexpectedOAuthError({ cause: error })
}

export type Access = Data.TaggedEnum<{
  /** A valid token. `respond` adds the CORS headers the library gives this request. */
  Granted: {
    readonly auth: OAuthResourceAuth
    readonly principal: Principal
    readonly respond: (response: HttpServerResponse.HttpServerResponse) => HttpServerResponse.HttpServerResponse
  }
  Refused: { readonly response: HttpServerResponse.HttpServerResponse }
}>
export const Access = Data.taggedEnum<Access>()

/** What the OAuth library runs on: its key-value store, and the current event, which it may keep alive. */
export class OAuthPlatform extends Context.Service<
  OAuthPlatform,
  {
    readonly kv: KvBackend
    readonly execution: Effect.Effect<ExecutionContext>
  }
>()("@tutor/api/auth/oauthServer/OAuthPlatform") {}

export class OAuthServer extends Context.Service<
  OAuthServer,
  {
    /** Where agents reach the tutor. It is also the resource their tokens are for. */
    readonly address: string
    /** Token, registration and metadata routes. */
    readonly routes: Effect.Effect<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest>
    /** Checks the request's bearer token. A personal token is valid only if the caller has already verified it. */
    readonly authenticate: (request: Request, personal: Option.Option<Principal>) => Effect.Effect<Access>
    /** The 403 that asks a client to step up to more scopes. */
    readonly stepUp: (auth: OAuthResourceAuth, scopes: ReadonlyArray<Scope>) => HttpServerResponse.HttpServerResponse
    readonly beginConsent: (
      request: Request
    ) => Effect.Effect<
      { readonly facts: ConsentFacts; readonly handle: string; readonly headers: globalThis.Headers },
      ConsentRefused
    >
    readonly denyConsent: (request: Request, handle: string) => Effect.Effect<globalThis.Headers, ConsentRefused>
    readonly approveConsent: (
      request: Request,
      handle: string,
      options: {
        readonly userId: string
        readonly scopes: ReadonlyArray<Scope>
        readonly props: (client: { readonly id: string; readonly name: string }) => GrantProps
      }
    ) => Effect.Effect<globalThis.Headers, ConsentRefused>
    /** The agents a user has let in by the consent page. Agents that were let in and have lapsed are gone. */
    readonly agentsOf: (userId: string) => Effect.Effect<ReadonlyArray<ConnectedAgent>>
    /** The same grants as the settings page lists them, with what each may do and when it was last used. */
    readonly grantsOf: (userId: string) => Effect.Effect<ReadonlyArray<GrantView>>
    /** Revokes one of the user's own grants and every token it gave. False when they have no such grant. */
    readonly revokeGrant: (userId: string, grantId: string) => Effect.Effect<boolean>
  }
>()("@tutor/api/auth/oauthServer") {
  /**
   * The one place the OAuth library's Promises meet Effect. The library owns tokens, grants and consent handles; nothing
   * here keeps a verdict between requests, so a revoked grant stops working at once.
   */
  static readonly layer = Layer.effect(
    this,
    Effect.gen(function* () {
      const { domain, stage } = yield* WorkerConfig
      const { execution, kv } = yield* OAuthPlatform
      const origin = siteOrigin(domain, stage)
      const address = `${origin}/mcp`
      const { authorization, resource } = makeServers(origin, address)
      const grants = yield* grantBook(kv)

      // The library swallows a failed token check into a 503, so the store reports its own failures. It runs in the
      // calling request's context, which is where that request's reporter and tracer are.
      const environment = Effect.map(Effect.context<never>(), (context): OAuthEnv => ({
        OAUTH_KV: kvNamespace(kv, (effect) => Effect.runPromiseWith(context)(Effect.withErrorReporting(effect)))
      }))

      const helpers = Effect.map(environment, (env) => authorization.getOAuthApi(env))
      const consentStep = <A>(step: (oauth: OAuthHelpers) => Promise<A>): Effect.Effect<A, ConsentRefused> =>
        Effect.flatMap(helpers, (oauth) => Effect.tryPromise({ try: () => step(oauth), catch: consentFailure })).pipe(
          Effect.catchTag("UnexpectedOAuthError", ({ cause }) => Effect.die(cause))
        )

      return {
        address,
        routes: Effect.gen(function* () {
          const request = yield* Effect.orDie(HttpServerRequest.toWeb(yield* HttpServerRequest.HttpServerRequest))
          const isResource = new URL(request.url).pathname.startsWith("/.well-known/oauth-protected-resource")
          const env = yield* environment
          const event = yield* execution
          return HttpServerResponse.fromWeb(
            yield* Effect.promise(() =>
              isResource
                ? resource.fetch(request, { ...env, accept: () => {} }, event)
                : authorization.fetch(request, env, event)
            )
          )
        }),
        authenticate: Effect.fn("OAuthServer.authenticate")(function* (request, personal) {
          const accepted: Array<Accepted> = []
          const env: ResourceEnv = {
            ...(yield* environment),
            ...(Option.isSome(personal) ? { personal: personal.value } : {}),
            accept: (grant) => void accepted.push(grant)
          }
          const event = yield* execution
          const response = yield* Effect.promise(() => resource.fetch(request, env, event))
          const grant = accepted[0]
          if (grant === undefined) return Access.Refused({ response: HttpServerResponse.fromWeb(response) })
          yield* grants.recordUse(grant.auth)
          return Access.Granted({
            auth: grant.auth,
            principal: principalOf(grant),
            respond: HttpServerResponse.setHeaders(Headers.fromInput(response.headers))
          })
        }),
        stepUp: (auth, scopes) => HttpServerResponse.fromWeb(insufficientScope(auth, [...scopes])),
        beginConsent: Effect.fn("OAuthServer.beginConsent")((request: Request) =>
          consentStep((oauth) =>
            oauth
              .parseAuthRequest(request)
              .then((asked) => Promise.all([oauth.describeConsent(asked), oauth.beginConsent(asked)]))
          ).pipe(Effect.map(([facts, consent]) => ({ facts, handle: consent.handle, headers: consent.headers })))
        ),
        denyConsent: Effect.fn("OAuthServer.denyConsent")((request: Request, handle: string) =>
          Effect.map(
            consentStep((oauth) => oauth.denyConsent(request, handle)),
            ({ headers }) => headers
          )
        ),
        approveConsent: Effect.fn("OAuthServer.approveConsent")(function* (request, handle, { props, scopes, userId }) {
          const approved = yield* consentStep((oauth) => oauth.approveConsent(request, handle, { scope: [...scopes] }))
          const { clientId, redirectUri, scope } = approved.request
          const client = yield* consentStep((oauth) => oauth.lookupClient(clientId))
          const granted = props({ id: `${clientId} ${redirectUri}`, name: client?.clientName ?? "" })
          const { redirectTo } = yield* consentStep((oauth) =>
            oauth.completeAuthorization({
              request: approved.request,
              userId,
              metadata: { agent: granted.agent, host: hostOf(redirectUri) },
              scope,
              props: granted
            })
          )
          approved.headers.set("location", redirectTo)
          return approved.headers
        }),
        agentsOf: (userId) => Effect.flatMap(helpers, (oauth) => agentsOfGrants(oauth, userId)),
        grantsOf: (userId) => Effect.flatMap(helpers, (oauth) => grants.grantsOf(oauth, userId)),
        revokeGrant: (userId, grantId) => Effect.flatMap(helpers, (oauth) => grants.revoke(oauth, userId, grantId))
      }
    })
  )
}

interface OAuthEnv {
  readonly OAUTH_KV: ReturnType<typeof kvNamespace>
}
interface Accepted {
  readonly auth: OAuthResourceAuth
  readonly props: GrantProps | Principal
}
interface ResourceEnv extends OAuthEnv {
  readonly personal?: Principal
  readonly accept: (grant: Accepted) => void
}

const isScope = Schema.is(Schema.Literals(SCOPES))
const isGrantProps = Schema.is(GrantProps)

const principalOf = ({ auth, props }: Accepted): Principal =>
  "tokenId" in props
    ? props
    : {
        ...props,
        tokenId: TokenId.make(`oauth:${auth.clientId}`),
        client: auth.clientId ?? "unknown",
        scopes: auth.scope.filter(isScope)
      }

const makeServers = (origin: string, address: string) => {
  const authorization = new OAuthAuthorizationServer<OAuthEnv>({
    issuer: origin,
    resources: [address],
    scopesSupported: [...GRANTABLE],
    clientRegistrationEndpoint: "/oauth/register",
    clientIdMetadataDocumentEnabled: true,
    accessTokenTTL: 3600,
    // A grant stays alive while the agent keeps using it, so a learner back after a break isn't signed out.
    refreshTokenIdleTTL: 30 * 86_400
  })
  const resource = new OAuthResourceServer<ResourceEnv, GrantProps | Principal>({
    resourceMetadata: {
      resource: address,
      authorization_servers: [origin],
      bearer_methods_supported: ["header"],
      resource_name: "Socratic tutor"
    },
    // What clients ask for first. Tutoring writes (create_course, record_check), and some clients (claude.ai) never
    // step up after a 403, so asking for read alone left them read-only. Advertised only: each tool still checks
    // its own scope, and the consent page lets the learner grant read alone.
    requiredScopes: [...GRANTABLE],
    validateToken: (env) => (audience, token) => {
      if (!isPersonalToken(token)) {
        // A grant whose props this version can't read counts as no grant, so the app asks the learner again.
        return authorization
          .validateToken(audience, token, env)
          .then((valid) => (valid !== null && isGrantProps(valid.props) ? valid : null))
      }
      const { personal } = env
      return Promise.resolve(
        personal === undefined ? null : { props: personal, audience, scope: [...personal.scopes], clientId: "personal" }
      )
    },
    // The router runs the request itself once the token is accepted, so this only hands the grant back.
    handler: {
      fetch: (_request, env, context) => {
        env.accept({ auth: context.auth, props: context.props })
        return new Response(null, { status: 204 })
      }
    }
  })
  return { authorization, resource }
}
