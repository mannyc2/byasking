import { expect } from "vitest"

/** The site both the API's tests and the end-to-end ones stand at. */
export const ORIGIN = "https://tutor-dev.tutor.test"

export const PROTOCOL = "2026-07-28"
const META = {
  "io.modelcontextprotocol/protocolVersion": PROTOCOL,
  "io.modelcontextprotocol/clientCapabilities": {},
  "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" }
}
const REDIRECT = "https://claude.ai/api/mcp/auth_callback"
const form = { "content-type": "application/x-www-form-urlencoded" }

/** Event ids, as an agent mints them: UUIDv7, numbered so a test can send one again. */
export const ev = (n: number) => `01890a5d-ac96-774b-bcce-${n.toString().padStart(12, "0")}`

/** An agent talking to the app the way Claude does: registers, gets a token, and calls tools at /mcp. */
export const connectorOf = (call: (path: string, init?: RequestInit) => Promise<Response>) => {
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
  /** The whole connector flow: discovery, registration, sign-in, consent, and the code for tokens with PKCE. */
  const connect = async (user: string, scope = "tutor:read tutor:write") => {
    const unknown = await call("/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}"
    })
    expect(unknown.status).toBe(401)
    expect(unknown.headers.get("www-authenticate")).toContain("/.well-known/oauth-protected-resource/mcp")
    const resource = (await (await call("/.well-known/oauth-protected-resource/mcp")).json()) as any
    expect(resource.authorization_servers).toEqual([ORIGIN])
    const server = (await (await call("/.well-known/oauth-authorization-server")).json()) as any
    expect(server.code_challenge_methods_supported).toContain("S256")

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
    const exchange = (code_verifier: string) =>
      call("/oauth/token", {
        method: "POST",
        headers: form,
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: back.searchParams.get("code")!,
          code_verifier,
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

  return { answerConsent, authorizeUrl, connect, consentPage, pkce, refresh, refreshing, register, rpc, tool }
}
