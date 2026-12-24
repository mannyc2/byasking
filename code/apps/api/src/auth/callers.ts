import { Array as Arr, Context, DateTime, Effect, Layer, Option, Redacted } from "effect"
import { HttpRouter, HttpServerRequest } from "effect/http"
import { AccountDirectory, isPersonalToken, type LearnerDirectoryRow, TokenEdgeVerifier } from "@tutor/auth"
import {
  Account,
  type AccountStatus,
  type Caller,
  Callers,
  ClientInteraction,
  ConnectedAgents,
  CrossOrigin,
  CurrentReader,
  CurrentVisitor,
  DeviceCodes,
  PersonalTokens,
  type Principal,
  RecentSignIn,
  SignedOut,
  type TokenView
} from "@tutor/core"
import { RateLimited, TokenId } from "@tutor/domain"
import type { CredentialWire } from "@tutor/learner-store/rpc"
import { ACCOUNT_DELETION_GRACE } from "../background/deleteAccount.ts"
import { refused } from "../http/refusals.ts"
import { EdgeLimiter, LearnerContacts, Learners, type User, WebAccounts } from "../services.ts"
import { DirectoryMiddleware, learnerOf } from "./d1Session.ts"
import { deviceCodes } from "./deviceCode.ts"
import { learnerServices } from "./learnerServices.ts"
import { OAuthServer } from "./oauthServer.ts"
import { bearerOf, isCrossSite } from "./request.ts"
import { requireRecent, WebSessions } from "./stepUp.ts"

/** The learner a sign-in lets in, with what differs between one by cookie and one by token. */
interface SignIn {
  readonly principal: Principal
  /** The account that signed in, which agents' grants belong to. None once it's gone. */
  readonly userId: Effect.Effect<Option.Option<string>>
  readonly email: Effect.Effect<Option.Option<string>>
  /** When it was made. A new sign-in is a new session or a new token, so this never moves while one is kept alive. */
  readonly madeAt: Effect.Effect<Option.Option<DateTime.Utc>>
}

/** The signed-in learner's principal when they act through the web app. On their own site they may do everything. */
export const webPrincipal = Effect.fn("WebAuth.webPrincipal")(function* (user: User) {
  const { jurisdiction, learnerId } = yield* learnerOf(user)
  const principal: Principal = {
    learnerId,
    tokenId: TokenId.make(`web:${learnerId}`),
    client: "web",
    agent: "web",
    scopes: ["tutor:read", "tutor:write", "tutor:manage"],
    jurisdiction
  }
  return principal
})

/**
 * A personal token's caller, and when the token was made. The signature is checked first with no I/O, so a forged token
 * costs nothing; then the learner's own object says whether the token still stands. Neither answer is kept between
 * requests.
 */
export const personalTokens = Effect.gen(function* () {
  const verifier = yield* TokenEdgeVerifier
  const learners = yield* Learners
  return Effect.fn("personalTokens.verify")(function* (token: string) {
    const parsed = isPersonalToken(token) ? yield* verifier.verifyEdge(token) : Option.none()
    if (Option.isNone(parsed)) return Option.none()
    const { jurisdiction, learnerId } = parsed.value
    const credential = yield* learners.object(parsed.value).authenticate({ token })
    return Option.map(credential, ({ agent, createdAt, scopes, tokenId }) => {
      const principal: Principal = { learnerId, tokenId, client: "personal", agent, scopes, jurisdiction }
      return { principal, createdAt }
    })
  })
})

const statusOf = Option.map(({ deleteAfter, status }: LearnerDirectoryRow): AccountStatus => ({
  status,
  deleteAfter: Option.getOrNull(deleteAfter)
}))

const view = ({ expiresAt, lastUsedAt, ...token }: typeof CredentialWire.Type): TokenView => ({
  ...token,
  expiresAt: Option.getOrNull(expiresAt),
  lastUsedAt: Option.getOrNull(lastUsedAt)
})

/** The callers of the request at hand: whoever its bearer token or its sign-in cookie says. */
const callersOf = Effect.gen(function* () {
  const learners = yield* Learners
  const accounts = yield* WebAccounts
  const contacts = yield* LearnerContacts
  const sessions = yield* WebSessions
  const oauth = yield* OAuthServer
  const limiter = yield* EdgeLimiter
  const verifier = yield* TokenEdgeVerifier
  const verify = yield* personalTokens
  const servicesOf = yield* learnerServices
  const codes = yield* deviceCodes
  const firstParty = Context.get(yield* Layer.build(ClientInteraction.firstParty), ClientInteraction)

  const tokensOf = (principal: Principal) => {
    const object = learners.object(principal)
    return PersonalTokens.of({
      list: Effect.map(object.listCredentials({}), Arr.map(view)),
      mint: Effect.fn("PersonalTokens.mint")(function* ({ agent = "other", expiresInDays = 90, name, scopes }) {
        const { hash, lastFour, prefix, token } = yield* verifier.mint(principal)
        const minted = { hash, prefix, lastFour }
        const credential = yield* object.mintCredential({
          name,
          agent,
          scopes: Arr.dedupe(scopes),
          expiresInDays,
          minted
        })
        return { ...view(credential), token }
      }),
      revoke: (tokenId) => object.revokeCredential({ tokenId }),
      revokeCurrent:
        principal.client === "personal"
          ? Effect.asVoid(object.revokeCredential({ tokenId: principal.tokenId }))
          : Effect.void
    })
  }

  const agentsOf = ({ principal, userId }: SignIn) => {
    const asUser = <A>(none: A, ask: (id: string) => Effect.Effect<A>) =>
      Effect.flatMap(userId, Option.match({ onNone: () => Effect.succeed(none), onSome: ask }))
    return ConnectedAgents.of({
      agents: Effect.gen(function* () {
        const [granted, tokens, now] = yield* Effect.all(
          [asUser([], oauth.agentsOf), learners.object(principal).listCredentials({}), DateTime.now],
          { concurrency: "unbounded" }
        )
        const held = tokens.filter(
          ({ expiresAt }) => !Option.exists(expiresAt, (end) => !DateTime.isGreaterThan(end, now))
        )
        // One agent can be in by both ways, or twice by one, so it stands where it was last let in.
        const latestFirst = [...granted, ...held]
          .toSorted((a, b) => DateTime.toEpochMillis(b.createdAt) - DateTime.toEpochMillis(a.createdAt))
          .map(({ agent }) => agent)
        return { agents: Arr.dedupe(latestFirst), address: oauth.address }
      }),
      grants: asUser([], oauth.grantsOf),
      revoke: (grantId) => asUser(false, (id) => oauth.revokeGrant(id, grantId))
    })
  }

  // oxlint-disable-next-line effecttsgo/return-effect-in-gen -- the outer Effect runs once, and the inner once for each request
  return Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest
    const directory = yield* AccountDirectory
    const inRequest = Effect.provideService(HttpServerRequest.HttpServerRequest, request)
    const rowOf = ({ learnerId }: Principal) => Effect.orDie(directory.findByLearnerId(learnerId))

    const callerOf = (signIn: SignIn): Context.Context<Caller> => {
      const { email, madeAt, principal } = signIn
      const { learnerId } = principal
      return servicesOf(principal).pipe(
        // What the learner does on our own pages and apps counts as their answer: nobody has to ask them again.
        Context.add(ClientInteraction, firstParty),
        Context.add(CurrentVisitor, { email }),
        Context.add(RecentSignIn, { require: (reason) => Effect.flatMap(madeAt, (at) => requireRecent(at, reason)) }),
        Context.add(PersonalTokens, tokensOf(principal)),
        Context.add(ConnectedAgents, agentsOf(signIn)),
        Context.add(DeviceCodes, codes(principal)),
        Context.add(Account, {
          status: Effect.map(rowOf(principal), statusOf),
          scheduleDeletion: Effect.map(
            Effect.orDie(directory.scheduleDeletion(learnerId, ACCOUNT_DELETION_GRACE)),
            statusOf
          ),
          undoDeletion: Effect.map(Effect.orDie(directory.undoDeletion(learnerId)), statusOf)
        })
      )
    }

    return Callers.of({
      bearer: bearerOf(request),
      fromBearer: Effect.fn("Callers.fromBearer")(function* (token) {
        const known = yield* verify(Redacted.value(token))
        if (Option.isNone(known)) return yield* new SignedOut({})
        const { createdAt, principal } = known.value
        if (!(yield* limiter.allow(`${principal.learnerId}:${principal.tokenId}`))) {
          return yield* new RateLimited({ retryInSeconds: 60 })
        }
        return callerOf({
          principal,
          userId: Effect.map(
            rowOf(principal),
            Option.map(({ userId }) => userId)
          ),
          email: contacts.emailOf(principal.learnerId),
          madeAt: Effect.succeedSome(createdAt)
        })
      }),
      fromCookie: Effect.gen(function* () {
        if (request.headers.cookie === undefined) return yield* new SignedOut({})
        if (isCrossSite(request)) return yield* new CrossOrigin({})
        const user = yield* inRequest(accounts.currentUser)
        if (Option.isNone(user)) return yield* new SignedOut({})
        const { email, id } = user.value
        return callerOf({
          principal: yield* Effect.provideService(webPrincipal(user.value), AccountDirectory, directory),
          userId: Effect.succeedSome(id),
          email: Effect.succeedSome(email),
          madeAt: inRequest(sessions.startedAt)
        })
      }).pipe(Effect.withSpan("Callers.fromCookie")),
      visitor: Context.make(CurrentReader, { reader: null }).pipe(
        Context.add(CurrentVisitor, { email: Effect.succeedNone })
      )
    })
  })
})

/** Works out who each request is from, for the typed API and for the routes beside it. */
export const CallersMiddleware = HttpRouter.middleware<{ provides: Callers }>()(
  Effect.map(callersOf, (callers) => (answer) => Effect.provideServiceEffect(answer, Callers, callers))
).combine(DirectoryMiddleware)

/** `SignedIn`, for a route that isn't one of the typed API's. It answers who may not come in as the typed API does. */
export const SignedInMiddleware = HttpRouter.middleware<{ provides: Caller }>()((answer) =>
  Callers.use((callers) =>
    Effect.matchEffect(Option.match(callers.bearer, { onNone: () => callers.fromCookie, onSome: callers.fromBearer }), {
      onFailure: refused,
      onSuccess: (caller) => Effect.provideContext(answer, caller)
    })
  )
).combine(CallersMiddleware)
