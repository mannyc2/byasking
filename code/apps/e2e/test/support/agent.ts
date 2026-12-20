import { expect } from "vitest"
import { ORIGIN, type Person, type Stack } from "../../src/harness.ts"

export const PROTOCOL = "2026-07-28"
const META = {
  "io.modelcontextprotocol/protocolVersion": PROTOCOL,
  "io.modelcontextprotocol/clientCapabilities": {},
  "io.modelcontextprotocol/clientInfo": { name: "e2e", version: "1" }
}
const REDIRECT = "https://claude.ai/api/mcp/auth_callback"
const form = { "content-type": "application/x-www-form-urlencoded" }

/** Event ids, as an agent mints them: UUIDv7, numbered so a test can send one again. */
export const ev = (n: number) => `01890a5d-ac96-774b-bcce-${n.toString().padStart(12, "0")}`

/** An agent talking to the stack the way Claude does: registers, gets a token, and calls tools at /mcp. */
export const agentOf = ({ call, page }: Stack) => {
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
        "mcp-protocol-version": PROTOCOL,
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
  /** Calls a tool and answers its result; a tool's own refusal is a result too, with isError set. */
  const tool = async (token: string, name: string, args: Record<string, unknown> = {}) => {
    const { json, status } = await rpc(token, "tools/call", { name, arguments: args })
    expect(status, JSON.stringify(json)).toBe(200)
    expect(json.error, JSON.stringify(json)).toBeUndefined()
    return json.result
  }
  /** Calls a tool that must succeed, and answers what it says. */
  const ok = async (token: string, name: string, args: Record<string, unknown> = {}) => {
    const result = await tool(token, name, args)
    expect(result.isError, JSON.stringify(result)).toBeFalsy()
    return result.structuredContent
  }

  const pkce = async () => {
    const verifier = crypto.randomUUID() + crypto.randomUUID()
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
    return { verifier, challenge: Buffer.from(digest).toString("base64url") }
  }
  /** Dynamic client registration, as claude.ai does it on first connect. */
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
  /** The whole connector flow: discovery, registration, sign-in, consent, and the code for tokens with PKCE. */
  const connect = async (who: Person, scope = "tutor:read tutor:write") => {
    const challenge401 = await call("/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}"
    })
    expect(challenge401.status).toBe(401)
    expect(challenge401.headers.get("www-authenticate")).toContain("/.well-known/oauth-protected-resource/mcp")
    const resource = (await (await call("/.well-known/oauth-protected-resource/mcp")).json()) as any
    expect(resource.authorization_servers).toEqual([ORIGIN])
    const server = (await (await call("/.well-known/oauth-authorization-server")).json()) as any
    expect(server.code_challenge_methods_supported).toContain("S256")

    const clientId = await register()
    const { challenge, verifier } = await pkce()
    const url = `/authorize?${new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: REDIRECT,
      scope,
      state: "xyz",
      code_challenge: challenge,
      code_challenge_method: "S256",
      resource: `${ORIGIN}/mcp`
    })}`
    const anonymous = await call(url)
    expect(anonymous.status).toBe(302)
    expect(anonymous.headers.get("location")).toContain("/sign-in?return_to=%2Fauthorize")

    const consent = await call(url, { headers: { cookie: `test_session=${who}` } })
    expect(consent.status).toBe(200)
    const html = await consent.text()
    expect(html).toContain("Allow Claude to tutor you?")
    const field = (name: string) => new RegExp(`name="${name}" value="([^"]+)"`).exec(html)![1]!
    const cookie = consent.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ")
    const body = new URLSearchParams({
      handle: field("handle"),
      csrf: field("csrf"),
      offered: field("offered"),
      decision: "approve"
    })
    for (const s of scope.split(" ")) body.append("scope", s)
    const approved = await call("/authorize", {
      method: "POST",
      headers: { ...form, cookie: `test_session=${who}; ${cookie}`, origin: ORIGIN },
      body
    })
    expect(approved.status).toBe(302)
    const back = new URL(approved.headers.get("location")!)
    expect(back.origin).toBe("https://claude.ai")
    expect(back.searchParams.get("state")).toBe("xyz")
    const exchange = (codeVerifier: string) =>
      call("/oauth/token", {
        method: "POST",
        headers: form,
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: back.searchParams.get("code")!,
          code_verifier: codeVerifier,
          client_id: clientId,
          redirect_uri: REDIRECT,
          resource: `${ORIGIN}/mcp`
        })
      })
    // A stolen code is worth nothing without the verifier.
    expect((await exchange("x".repeat(64))).status).toBe(400)
    const tokens = await exchange(verifier)
    expect(tokens.status).toBe(200)
    return { ...((await tokens.json()) as any), clientId } as {
      access_token: string
      refresh_token: string
      clientId: string
    }
  }
  /** The refresh grant's answer as it comes. */
  const refreshing = (clientId: string, refreshToken: string) =>
    call("/oauth/token", {
      method: "POST",
      headers: form,
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken, client_id: clientId })
    })
  const refresh = async (clientId: string, refreshToken: string) => {
    const res = await refreshing(clientId, refreshToken)
    expect(res.status).toBe(200)
    return res.json<{ access_token: string; refresh_token: string }>()
  }

  /** A personal token for Claude Code, minted on the settings page as the learner would. */
  const personalToken = async (who: Person, agent = "claude_code") => {
    const minted = await page(who, "/api/tokens", { method: "POST", body: { name: "Laptop", agent } })
    expect(minted.status, JSON.stringify(minted.json)).toBe(201)
    return minted.json as { token: string; tokenId: string; prefix: string; lastFour: string }
  }

  return { connect, ok, personalToken, refresh, refreshing, rpc, tool }
}
