import { Effect } from "effect"
import { expect } from "vitest"
import { TokenEdgeVerifier } from "@tutor/auth"
import type { Agent } from "@tutor/domain"
import { type makeTestApp, ORIGIN } from "./harness.ts"

const META = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientCapabilities": {},
  "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" }
}
const REDIRECT = "https://claude.ai/api/mcp/auth_callback"
const form = { "content-type": "application/x-www-form-urlencoded" }

export const ev = (n: number) => `01890a5d-ac96-774b-bcce-${n.toString().padStart(12, "0")}`
export const COURSE = {
  courseId: "logic",
  title: "Logic",
  skills: [{ id: "truth-tables", name: "Truth tables", prerequisites: [] }]
}

/** An agent talking to the app the way Claude does: registers, gets a token, and calls tools at /mcp. */
export const agentOf = ({ call, learnerFor, objectOf, runtime }: ReturnType<typeof makeTestApp>) => {
  let id = 0
  const rpc = async (
    token: string,
    method: string,
    params: Record<string, unknown> = {},
    headers: Record<string, string> = {}
  ) => {
    const res = await call("/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2026-07-28",
        "mcp-method": method,
        ...(typeof params.name === "string" ? { "mcp-name": params.name } : {}),
        ...headers
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params: { ...params, _meta: META } })
    })
    const text = await res.text()
    const data =
      text
        .split("\n")
        .find((line) => line.startsWith("data:"))
        ?.slice(5) ?? text
    return { status: res.status, headers: res.headers, json: data === "" ? undefined : JSON.parse(data) }
  }
  const tool = async (token: string, name: string, args: Record<string, unknown> = {}) => {
    const { json, status } = await rpc(token, "tools/call", { name, arguments: args })
    expect(status, JSON.stringify(json)).toBe(200)
    return json.result
  }

  const pkce = async () => {
    const verifier = "v".repeat(43)
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
    return { verifier, challenge: Buffer.from(digest).toString("base64url") }
  }
  const register = async () => {
    const res = await call("/oauth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: "Claude",
        redirect_uris: [REDIRECT],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"]
      })
    })
    expect(res.status).toBe(201)
    return ((await res.json()) as any).client_id as string
  }
  const authorizeUrl = (clientId: string, challenge: string, scope: string) =>
    `/authorize?${new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: REDIRECT,
      scope,
      state: "xyz",
      code_challenge: challenge,
      code_challenge_method: "S256",
      resource: `${ORIGIN}/mcp`
    })}`
  /** Opens the consent page as a signed-in user and reads the form it shows. */
  const consentPage = async (url: string, user: string) => {
    const page = await call(url, { headers: { cookie: `test_session=${user}` } })
    expect(page.status).toBe(200)
    const html = await page.text()
    const field = (name: string) => new RegExp(`name="${name}" value="([^"]+)"`).exec(html)![1]!
    return {
      html,
      handle: field("handle"),
      csrf: field("csrf"),
      offered: field("offered"),
      policy: page.headers.get("content-security-policy"),
      cookie: page.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; ")
    }
  }
  /** Sends the consent form back, with the boxes left checked and anything else the test changes. */
  const answerConsent = (
    page: Awaited<ReturnType<typeof consentPage>>,
    user: string,
    scopes: ReadonlyArray<string>,
    changes: Record<string, string> = {}
  ) => {
    const { csrf, handle, offered } = page
    const body = new URLSearchParams({ handle, csrf, offered, decision: "approve", ...changes })
    for (const s of scopes) body.append("scope", s)
    return call("/authorize", {
      method: "POST",
      headers: { ...form, cookie: `test_session=${user}; ${page.cookie}`, origin: ORIGIN },
      body
    })
  }
  /** Runs the whole connector flow: register, sign in, consent, code for tokens. */
  const connect = async (user: string, scope: string) => {
    const clientId = await register()
    const { challenge, verifier } = await pkce()
    const url = authorizeUrl(clientId, challenge, scope)
    const anonymous = await call(url)
    expect(anonymous.status).toBe(302)
    expect(anonymous.headers.get("location")).toContain("/sign-in?return_to=%2Fauthorize")

    const page = await consentPage(url, user)
    expect(page.html).toContain("Allow Claude to tutor you?")
    const approved = await answerConsent(page, user, scope.split(" "))
    expect(approved.status).toBe(302)
    const back = new URL(approved.headers.get("location")!)
    expect(back.origin).toBe("https://claude.ai")
    expect(back.searchParams.get("state")).toBe("xyz")
    const tokens = await call("/oauth/token", {
      method: "POST",
      headers: form,
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: back.searchParams.get("code")!,
        code_verifier: verifier,
        client_id: clientId,
        redirect_uri: REDIRECT,
        resource: `${ORIGIN}/mcp`
      })
    })
    expect(tokens.status).toBe(200)
    return { ...((await tokens.json()) as any), clientId } as {
      access_token: string
      refresh_token: string
      clientId: string
    }
  }
  const refresh = async (clientId: string, refreshToken: string) =>
    (
      await call("/oauth/token", {
        method: "POST",
        headers: form,
        body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken, client_id: clientId })
      })
    ).json<{ access_token: string; refresh_token: string }>()

  /** A personal token for Claude Code: signed with the app's own key, and known to the learner's object. */
  const personalToken = async (
    user: "ada" | "bob",
    { agent = "claude_code", expiresInDays = 90 }: { readonly agent?: Agent; readonly expiresInDays?: number } = {}
  ) => {
    const learner = await learnerFor(user)
    const object = objectOf(learner.learnerId)
    return runtime.runPromise(
      Effect.gen(function* () {
        const { token, ...minted } = yield* (yield* TokenEdgeVerifier).mint(learner)
        const { tokenId } = yield* object.mintCredential({
          name: "Laptop",
          agent,
          scopes: ["tutor:read", "tutor:write"],
          expiresInDays,
          minted
        })
        return {
          token,
          tokenId,
          learnerId: learner.learnerId,
          revoke: () => runtime.runPromise(object.revokeCredential({ tokenId }))
        }
      })
    )
  }

  return { answerConsent, authorizeUrl, connect, consentPage, personalToken, pkce, refresh, register, rpc, tool }
}
