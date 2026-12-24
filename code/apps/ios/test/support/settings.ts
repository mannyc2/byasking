import { TestDevice } from "@effect/ui-native/testing"
import { Effect } from "effect"
import { Locator } from "effect/ui/testing"
import { IosRoute, type SettingsTab } from "../../src/routes.ts"
import { type Answer, type Answers, button, openApp, phone, signedOut, tab, TOKEN } from "./phone.ts"

export const EMAIL = "ada@example.com"

/** A minted token's secret, as the server shows it once. */
export const SECRET = "stp_live_abcdefghijklmnopqrstuvwxyz0123"

/** The token an approved code gives the phone in place of `TOKEN`. */
export const RENEWED = "stp_renewed_0123456789abcdefghij"

/** What a token may do: everything, everything but what takes a sign-in from the last ten minutes, or only read and record. */
type Power = "fresh" | "stale" | "pasted"

type ServerOptions = {
  /** What the token the phone starts with may do. */
  readonly signIn?: Power
  /** Whose account lets the phone in with a code. Ada's own, when not given. */
  readonly approvedBy?: "ada" | "bob"
  readonly billing?: Record<string, unknown>
}

const BUDGET = { monthKey: "2026-12", usedMicroCents: 150_000_000, capMicroCents: 500_000_000, percentUsed: 30 }

/** A Pro plan that renews, a third of its budget spent, on the server's own key. */
export const proPlan = (spend: Record<string, unknown> = {}) => ({
  plan: "pro",
  status: "active",
  currentPeriodEnd: "2027-01-05T00:00:00.000Z",
  cancelAtPeriodEnd: false,
  manageable: true,
  pays: "platform",
  period: { monthKey: "2026-12", startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2027-01-01T00:00:00.000Z" },
  spend: { ...BUDGET, warningAt80: false, exhausted: false, byoActive: false, ...spend }
})

const usageOf = (plan: Record<string, unknown>) => ({
  period: plan["period"],
  spend: plan["spend"],
  sources: [
    { source: "chat", calls: 12, inputTokens: 40_000, outputTokens: 9_000, microCents: 110_000_000 },
    { source: "grader", calls: 4, inputTokens: 8_000, outputTokens: 1_000, microCents: 40_000_000 },
    { source: "beat_writer", calls: 0, inputTokens: 0, outputTokens: 0, microCents: 0 },
    { source: "narration", calls: 0, inputTokens: 0, outputTokens: 0, microCents: 0 },
    { source: "course_draft", calls: 0, inputTokens: 0, outputTokens: 0, microCents: 0 }
  ]
})

/** What only the learner may do, and an app they let manage the account. */
const MANAGED =
  /^(\w+ \/api\/(tokens|grants|export)|(PUT|DELETE) \/api\/keys|POST \/api\/account|PATCH \/api\/settings)/

/** The API Worker's account routes, as `@tutor/core` declares them, over state the test can read. */
export const settingsServer = ({ approvedBy = "ada", billing = proPlan(), signIn = "fresh" }: ServerOptions = {}) => {
  let approve = () => {}
  const approval = new Promise<void>((resolve) => {
    approve = resolve
  })
  const state = {
    settings: {
      name: null,
      timeZone: "Europe/Athens",
      nudgesEnabled: true,
      nudgeTime: "08:30",
      appearance: { theme: "light", motion: "device", pace: null }
    } as Record<string, unknown>,
    tokens: [
      {
        tokenId: "tok_laptop",
        name: "laptop",
        agent: "other",
        prefix: "stp_",
        lastFour: "wxyz",
        scopes: ["tutor:read"],
        createdAt: "2026-12-01T09:00:00.000Z",
        expiresAt: null,
        lastUsedAt: null
      }
    ] as Array<Record<string, unknown>>,
    key: { configured: false, lastFour: null as string | null, updatedAt: null as string | null },
    account: { status: "active", deleteAfter: null as string | null },
    grants: [
      {
        grantId: "grant_cursor",
        agent: "cursor",
        host: "cursor.com",
        scopes: ["tutor:read", "tutor:write"],
        lastUsedAt: null
      }
    ] as Array<Record<string, unknown>>,
    /** The tokens that still work, and whose they are. */
    signedIn: new Map<string, { readonly learnerId: string; readonly power: Power }>([
      [TOKEN, { learnerId: "lrn_ada", power: signIn }]
    ])
  }
  const parse = (body: string | undefined): Record<string, unknown> =>
    body === undefined || body === "" ? {} : JSON.parse(body)
  const field = (body: string | undefined, name: string): string => {
    const value = parse(body)[name]
    return typeof value === "string" ? value : ""
  }
  const stepUp = (reason: string) =>
    Response.json({ _tag: "StepUpRequired", reason, maxAgeSeconds: 600 }, { status: 403 })
  const answer = (url: URL, method: string, body: string | undefined, bearer: string | undefined): Answer => {
    const route = `${method} ${url.pathname}`
    if (route === "POST /oauth/device/code") {
      return Response.json({
        device_code: "dc-1",
        user_code: "WDJB-MJHT",
        verification_uri: "https://tutor.byasking.com/device",
        verification_uri_complete: "https://tutor.byasking.com/device?user_code=WDJB-MJHT",
        expires_in: 600,
        interval: 0
      })
    }
    if (route === "POST /oauth/device/token") {
      return Effect.promise(async () => {
        await approval
        state.signedIn.set(RENEWED, { learnerId: `lrn_${approvedBy}`, power: "fresh" })
        return Response.json({ access_token: RENEWED, token_type: "Bearer", expires_in: 7_776_000 })
      })
    }
    const caller = state.signedIn.get(bearer ?? "")
    if (bearer === undefined || caller === undefined) return signedOut()
    if (caller.power === "pasted" && MANAGED.test(route)) {
      return Response.json({ _tag: "ScopeMissing", needed: "tutor:manage" }, { status: 403 })
    }
    switch (route) {
      case "GET /api/whoami":
        return Response.json({
          learnerId: caller.learnerId,
          client: "byasking",
          agent: "other",
          scopes: ["tutor:read", "tutor:write", ...(caller.power === "pasted" ? [] : ["tutor:manage"])],
          timeZone: "Europe/Athens"
        })
      case "POST /api/sign-out":
        state.signedIn.delete(bearer)
        return new Response(null, { status: 204 })
      case "GET /api/me":
        return Response.json({ email: EMAIL })
      case "GET /api/reviews/due":
        return Response.json({ dueNow: [], dueLaterToday: [], nextDueAt: null })
      case "GET /api/agents":
        return Response.json({ agents: ["cursor"], address: "https://tutor.test/mcp" })
      case "GET /api/settings":
        return Response.json(state.settings)
      case "PATCH /api/settings":
        state.settings = { ...state.settings, ...parse(body) }
        return Response.json(state.settings)
      case "GET /api/tokens":
        return Response.json({ tokens: state.tokens })
      case "POST /api/tokens": {
        if (caller.power === "stale") return stepUp("token")
        const { name, scopes } = parse(body)
        const made = {
          tokenId: "tok_new",
          name,
          agent: "other",
          prefix: "stp_",
          lastFour: SECRET.slice(-4),
          scopes,
          createdAt: "2026-12-20T09:00:00.000Z",
          expiresAt: null,
          lastUsedAt: null
        }
        state.tokens = [...state.tokens, made]
        return Response.json({ ...made, token: SECRET }, { status: 201 })
      }
      case "GET /api/grants":
        return Response.json({ grants: state.grants })
      case "GET /api/billing/plan":
        return Response.json(billing)
      case "GET /api/billing/usage":
        return Response.json(usageOf(billing))
      case "GET /api/keys/anthropic":
        return Response.json(state.key)
      case "PUT /api/keys/anthropic": {
        const key = field(body, "key")
        if (caller.power === "stale") return stepUp("key")
        if (!key.startsWith("sk-ant-")) {
          return Response.json({ _tag: "TextRejected", field: "The key", reason: "it isn't a key" }, { status: 422 })
        }
        state.key = { configured: true, lastFour: key.slice(-4), updatedAt: "2026-12-20T09:00:00.000Z" }
        return Response.json(state.key)
      }
      case "DELETE /api/keys/anthropic":
        state.key = { configured: false, lastFour: null, updatedAt: null }
        return new Response(null, { status: 204 })
      case "GET /api/account/status":
        return Response.json(state.account)
      case "POST /api/account/delete":
        if (caller.power === "stale") return stepUp("delete")
        state.account = { status: "deleting", deleteAfter: "2026-12-27T09:00:00.000Z" }
        return Response.json(state.account)
      case "POST /api/account/delete/undo":
        state.account = { status: "active", deleteAfter: null }
        return Response.json(state.account)
      case "GET /api/export":
        return Response.json({
          events: [],
          nextAfterSeq: null
        })
    }
    if (method === "DELETE" && url.pathname.startsWith("/api/tokens/")) {
      const id = decodeURIComponent(url.pathname.split("/").at(-1) ?? "")
      state.tokens = state.tokens.filter((token) => token["tokenId"] !== id)
      return new Response(null, { status: 204 })
    }
    if (method === "DELETE" && url.pathname.startsWith("/api/grants/")) {
      const id = decodeURIComponent(url.pathname.split("/").at(-1) ?? "")
      state.grants = state.grants.filter((grant) => grant["grantId"] !== id)
      return new Response(null, { status: 204 })
    }
    return new Response(null, { status: 404 })
  }
  return {
    state,
    answer,
    /** Types the code the phone shows on the site. The phone hears of it on its next ask. */
    approve: () => approve()
  }
}

/** Every node VoiceOver can reach: a covered screen in the stack hides its whole subtree. */
const reachable = (node: Locator.Node): ReadonlyArray<Locator.Node> =>
  node.props?.["accessibilityElementsHidden"] === true ? [] : [node, ...(node.children ?? []).flatMap(reachable)]

/** Matches of `locator` on the screen on top, not on the ones it covers. */
export const onTop = (locator: Locator.Locator) =>
  Locator.make(`${locator.description} on top`, (root) => {
    const shown = new Set(reachable(root))
    return locator.all(root).filter((node) => shown.has(node))
  })

export type Server = { readonly answer: Answers }
export type Opened = {
  readonly play: Effect.Success<typeof openApp>
  readonly device: TestDevice.TestDevice
  readonly api: ReturnType<typeof phone>["api"]
}

export const tap = { x: 0, y: 0 }

/** Signed in, on Settings' list, through its tab. */
export const inSettings = <A, E, R>(server: Server, body: (opened: Opened) => Effect.Effect<A, E, R>) => {
  const { api, layer } = phone({ answer: server.answer, token: TOKEN })
  return Effect.gen(function* () {
    const play = yield* openApp
    yield* play.fire(tab("Settings"), "press", tap)
    yield* play.expect(button("Profile")).toExist()
    const device = yield* TestDevice.TestDevice
    return yield* body({ play, device, api })
  }).pipe(Effect.scoped, Effect.provide(layer))
}

export const top = ({ play }: Opened) => play.root.model()?.stack.at(-1)?.route

export const sectionRoute = (tabName?: SettingsTab) =>
  IosRoute.Settings({ search: tabName === undefined ? {} : { tab: tabName } })

/** From the list into a section by its row. */
export const open = (opened: Opened, label: string) => opened.play.fire(button(label), "press", tap)

export const bodies = (opened: Opened, method: string, path: string) =>
  opened.api
    .sent(path)
    .flatMap((sent) => (sent.method === method && sent.body !== undefined ? [JSON.parse(sent.body)] : []))

export const calls = (opened: Opened, method: string, path: string) =>
  opened.api.sent(path).filter((sent) => sent.method === method).length
