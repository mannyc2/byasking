import {
  AuthorizationError,
  CimdFetchError,
  insufficientScope,
  OAuthAuthorizationServer,
  OAuthResourceServer,
  type OAuthResourceContext
} from "@cloudflare/workers-oauth-provider"
import { covers, SCOPES } from "@tutor/capability"
import { contractByName, type LearnerStore, type Principal } from "@tutor/core"
import { signConsent, verifyConsent } from "./csrf.ts"
import { handleLive } from "./live.ts"
import { handleSessionApi } from "./sessionApi.ts"
import { checkEmailPage, consentPage, errorPage, htmlHeaders, signInPage } from "./pages.ts"

type Scope = Principal["scopes"][number]
type Agent = Principal["agent"]

export interface User {
  readonly id: string
  readonly email: string
}

/** What the router needs from the platform. The Worker builds this from its bindings; tests build it from fakes. */
export interface ApiDeps {
  /** Principal for an stp_ token, or null. */
  readonly authenticatePersonal: (token: string) => Promise<Principal | null>
  readonly timeZoneOf: (learnerId: string) => Promise<string>
  readonly storeFor: (principal: Principal) => LearnerStore["Service"]
  readonly stateless: (request: Request, principal: Principal, store: LearnerStore["Service"]) => Promise<Response>
  /** The 2025-11-25 lane, sessionful, in its own Durable Object. */
  readonly legacy?: (request: Request, principal: Principal, store: LearnerStore["Service"]) => Promise<Response>
  /** Web session from the sign-in cookie. */
  readonly currentUser: (request: Request) => Promise<User | null>
  /** Sends the magic link; the link lands on `callbackPath` signed in. */
  readonly sendMagicLink: (request: Request, email: string, callbackPath: string) => Promise<void>
  /** Better Auth's own routes under /auth/. */
  readonly authRoutes: (request: Request) => Promise<Response>
  readonly verifyTurnstile?: (token: string, ip: string | null) => Promise<boolean>
  readonly turnstileSiteKey?: string
  /** Edge screen, per token: false means over the limit. */
  readonly edgeLimit?: (key: string) => Promise<boolean>
  readonly consentSecret: string
  /** The learner's account row, made on first sign-in. */
  readonly ensureAccount: (user: User) => Promise<void>
  /** Forwards a live-socket upgrade to the learner's object. */
  readonly live?: (learnerId: string, request: Request) => Promise<Response>
}

export interface GrantProps {
  readonly learnerId: string
  readonly agent: Agent
}

const DEPS = Symbol.for("tutor/api/deps")
type Env = { OAUTH_KV: unknown; [DEPS]?: ApiDeps }
const depsOf = (env: Env) => env[DEPS]!

/** Scopes M0 grants by OAuth. Manage needs step-up, which arrives with the manage tools in M1. */
const GRANTABLE: ReadonlyArray<Scope> = ["tutor:read", "tutor:write"]

const agentOf = (clientId: string, clientName: string): Agent => {
  const text = `${clientId} ${clientName}`.toLowerCase()
  if (text.includes("claude.ai") || text.includes("anthropic.com")) return "claude_ai"
  if (text.includes("claude code")) return "claude_code"
  if (text.includes("cursor")) return "cursor"
  if (text.includes("chatgpt") || text.includes("openai.com")) return "chatgpt"
  return "other"
}

const safeReturn = (value: string | null) =>
  value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/"

/** Which scope this MCP request needs, from the Mcp-Name header or the body of a tools/call. */
const neededScope = async (request: Request): Promise<Scope | undefined> => {
  let name = request.headers.get("mcp-name")
  if (!name && request.method === "POST") {
    const body = (await request.clone().json().catch(() => null)) as any
    if (body && body.method === "tools/call" && typeof body.params?.name === "string") name = body.params.name
  }
  return name ? contractByName.get(name)?.scope : undefined
}

const LEGACY_VERSIONS = new Set(["2025-11-25"])

const isLegacy = async (request: Request) => {
  const version = request.headers.get("mcp-protocol-version")
  if (version) return LEGACY_VERSIONS.has(version)
  if (request.headers.get("mcp-session-id")) return true
  if (request.method !== "POST") return false
  const body = (await request.clone().json().catch(() => null)) as any
  return body?.method === "initialize" && LEGACY_VERSIONS.has(body?.params?.protocolVersion)
}

export const makeApi = (config: { readonly origin: string }) => {
  const origin = config.origin.replace(/\/$/, "")
  const resource = `${origin}/mcp`

  const authorizationServer = new OAuthAuthorizationServer<any>({
    issuer: origin,
    resources: [resource],
    scopesSupported: [...SCOPES],
    clientRegistrationEndpoint: "/oauth/register",
    clientIdMetadataDocumentEnabled: true,
    accessTokenTTL: 3600,
    // A grant stays alive while the agent keeps using it, so a learner back after a break isn't signed out.
    refreshTokenIdleTTL: 30 * 86_400
  })

  const mcp = new OAuthResourceServer<any, GrantProps | Principal>({
    resourceMetadata: {
      resource,
      authorization_servers: [origin],
      bearer_methods_supported: ["header"],
      resource_name: "Socratic tutor"
    },
    // What clients ask for first. Tutoring writes (create_course, record_check), and some clients (claude.ai) never
    // step up after a 403, so asking for read alone left them read-only. Advertised only: each tool still checks
    // its own scope, and the consent page lets the learner grant read alone.
    requiredScopes: [...GRANTABLE],
    validateToken: (env: Env) => async (res: string, token: string) => {
      if (token.startsWith("stp_")) {
        const principal = await depsOf(env).authenticatePersonal(token)
        if (!principal) return null
        return { props: principal, audience: res, scope: [...principal.scopes], userId: principal.learnerId, clientId: "personal" }
      }
      return authorizationServer.validateToken(res, token, env)
    },
    handler: {
      async fetch(request: Request, env: Env, ctx: OAuthResourceContext<GrantProps | Principal>) {
        const deps = depsOf(env)
        const scopes = ctx.auth.scope.filter((s): s is Scope => (SCOPES as ReadonlyArray<string>).includes(s))
        const principal: Principal = "tokenId" in ctx.props
          ? ctx.props
          : {
            learnerId: ctx.props.learnerId as Principal["learnerId"],
            tokenId: `oauth:${ctx.auth.clientId}` as Principal["tokenId"],
            client: ctx.auth.clientId ?? "unknown",
            agent: ctx.props.agent,
            scopes,
            timeZone: await deps.timeZoneOf(ctx.props.learnerId)
          }
        if (deps.edgeLimit && !(await deps.edgeLimit(`${principal.learnerId}:${principal.tokenId}`))) {
          return new Response(JSON.stringify({ error: "rate_limited", message: "Too many requests. Retry in 60 s." }), {
            status: 429,
            headers: { "content-type": "application/json", "retry-after": "60" }
          })
        }
        const needed = await neededScope(request)
        if (needed && !covers(principal.scopes, needed)) {
          return insufficientScope(ctx.auth, needed === "tutor:read" ? ["tutor:read"] : ["tutor:read", needed])
        }
        const store = deps.storeFor(principal)
        if (await isLegacy(request)) {
          if (!deps.legacy) {
            return Response.json(
              { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Use MCP protocol version 2026-07-28." } },
              { status: 400 }
            )
          }
          return deps.legacy(request, principal, store)
        }
        return deps.stateless(request, principal, store)
      }
    }
  })

  const authorize = async (request: Request, env: Env, deps: ApiDeps): Promise<Response> => {
    const oauth = authorizationServer.getOAuthApi(env)
    try {
      const user = await deps.currentUser(request)
      if (request.method === "GET") {
        if (!user) {
          const url = new URL(request.url)
          const signIn = new URL("/sign-in", origin)
          signIn.searchParams.set("return_to", url.pathname + url.search)
          return Response.redirect(signIn.toString(), 302)
        }
        const authRequest = await oauth.parseAuthRequest(request)
        const details = await oauth.describeConsent(authRequest)
        const consent = await oauth.beginConsent(authRequest)
        const csrf = await signConsent(deps.consentSecret, consent.handle, user.id)
        const shown = details.scope.filter((s: string) => (GRANTABLE as ReadonlyArray<string>).includes(s))
        const facts = { ...details, scope: shown.length > 0 ? shown : ["tutor:read", "tutor:write"] }
        return new Response(consentPage(facts, { handle: consent.handle, csrf, email: user.email }), {
          headers: htmlHeaders(consent.headers)
        })
      }
      if (request.method !== "POST") return new Response(null, { status: 405, headers: { allow: "GET, POST" } })
      const form = await request.formData()
      const handle = String(form.get("handle") ?? "")
      if (!user || !(await verifyConsent(deps.consentSecret, handle, user.id, String(form.get("csrf") ?? "")))) {
        return new Response(errorPage("This page expired or belongs to another sign-in. Start connecting again from your app."), {
          status: 400,
          headers: htmlHeaders()
        })
      }
      if (form.get("decision") !== "approve") {
        const denied = await oauth.denyConsent(request, handle)
        return new Response(null, { status: 302, headers: denied.headers })
      }
      const scope = form.getAll("scope").map(String).filter((s: string) => (GRANTABLE as ReadonlyArray<string>).includes(s))
      if (scope.length === 0) scope.push("tutor:read")
      const approved = await oauth.approveConsent(request, handle, { scope })
      const client = await oauth.lookupClient(approved.request.clientId)
      const props: GrantProps = { learnerId: user.id, agent: agentOf(`${approved.request.clientId} ${approved.request.redirectUri}`, client?.clientName ?? "") }
      const { redirectTo } = await oauth.completeAuthorization({
        request: approved.request,
        userId: user.id,
        metadata: { agent: props.agent },
        scope: approved.request.scope,
        props
      })
      approved.headers.set("location", redirectTo)
      return new Response(null, { status: 302, headers: approved.headers })
    } catch (error) {
      if (error instanceof AuthorizationError && (error as AuthorizationError).redirectTo) return Response.redirect((error as AuthorizationError).redirectTo!, 302)
      if (error instanceof AuthorizationError || error instanceof CimdFetchError) {
        const message = error instanceof AuthorizationError ? error.description : "This app could not be verified."
        return new Response(errorPage(message), { status: 400, headers: htmlHeaders() })
      }
      throw error
    }
  }

  const signIn = async (request: Request, deps: ApiDeps): Promise<Response> => {
    const url = new URL(request.url)
    if (request.method === "GET") {
      const returnTo = safeReturn(url.searchParams.get("return_to"))
      return new Response(signInPage({ returnTo, ...(deps.turnstileSiteKey ? { turnstileSiteKey: deps.turnstileSiteKey } : {}) }), {
        headers: htmlHeaders()
      })
    }
    const form = await request.formData()
    const returnTo = safeReturn(String(form.get("return_to") ?? "/"))
    const email = String(form.get("email") ?? "").trim()
    if (deps.verifyTurnstile) {
      const ok = await deps.verifyTurnstile(String(form.get("cf-turnstile-response") ?? ""), request.headers.get("cf-connecting-ip"))
      if (!ok) {
        return new Response(signInPage({ returnTo, error: "Please complete the check and try again.", ...(deps.turnstileSiteKey ? { turnstileSiteKey: deps.turnstileSiteKey } : {}) }), {
          status: 400,
          headers: htmlHeaders()
        })
      }
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return new Response(signInPage({ returnTo, error: "That doesn't look like an email address." }), { status: 400, headers: htmlHeaders() })
    }
    await deps.sendMagicLink(request, email, returnTo)
    return new Response(checkEmailPage(), { headers: htmlHeaders() })
  }

  return {
    authorizationServer,
    async fetch(request: Request, env: Record<string, unknown>, ctx: ExecutionContext, deps: ApiDeps): Promise<Response> {
      const scoped: Env = { ...(env as any), [DEPS]: deps }
      const { pathname } = new URL(request.url)
      if (pathname === "/mcp" || pathname.startsWith("/mcp/") || pathname.startsWith("/.well-known/oauth-protected-resource")) {
        return mcp.fetch(request, scoped, ctx)
      }
      if (pathname === "/authorize") return authorize(request, scoped, deps)
      if (pathname === "/sign-in") return signIn(request, deps)
      if (pathname.startsWith("/auth/")) return deps.authRoutes(request)
      // The web app's API. It arrives through the web Worker's service binding, on the web app's origin.
      if (pathname === "/api/me") {
        const user = await deps.currentUser(request)
        return Response.json({ email: user?.email ?? null }, { headers: { "cache-control": "no-store" } })
      }
      const live = await handleLive(request, deps)
      if (live !== null) return live
      const session = await handleSessionApi(request, deps)
      if (session !== null) return session
      if (pathname === "/") {
        const user = await deps.currentUser(request)
        if (user) await deps.ensureAccount(user)
        return new Response(user ? `Signed in as ${user.email}.` : "Socratic tutor. Connect your agent to /mcp.", {
          headers: { "content-type": "text/plain; charset=utf-8" }
        })
      }
      return authorizationServer.fetch(request, scoped, ctx)
    }
  }
}
