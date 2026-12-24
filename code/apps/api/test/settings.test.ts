import { afterEach, describe, expect, it, vi } from "vitest"
import { Effect } from "effect"
import { Mailer, type MailMessage } from "../src/mail.ts"
import { KvTable, tableBackend } from "../src/oauthStore.ts"
import { NotificationsConsumer, NotificationStore } from "../src/queues/notifications.ts"
import { nodeSql } from "../src/testing/sqlite.ts"
import { appForTest, ORIGIN } from "./support/harness.ts"
import { batchOf } from "./support/queue.ts"

const NOW = Date.UTC(2026, 11, 19, 12)
const KEY = `sk-ant-api03-${"k".repeat(80)}TAIL`

afterEach(() => void vi.useRealTimers())

describe("the settings page's calls", () => {
  it("read and change the learner's preferences, from their own pages only", async () => {
    const { page } = appForTest()
    expect(await page("/api/settings", { user: null })).toMatchObject({ status: 401, json: { _tag: "SignedOut" } })
    expect(await page("/api/settings", { headers: { "sec-fetch-site": "cross-site" } })).toMatchObject({
      status: 403,
      json: { _tag: "CrossOrigin" }
    })
    expect((await page("/api/settings")).json).toEqual({
      name: null,
      timeZone: "UTC",
      nudgesEnabled: false,
      nudgeTime: "08:30",
      appearance: { theme: "light", motion: "device", pace: null }
    })
    const patch = (body: unknown) => page("/api/settings", { method: "PATCH", body })
    const changed = await patch({
      name: "Ada",
      timeZone: "Europe/Paris",
      nudgesEnabled: true,
      appearance: { motion: "reduce" }
    })
    expect(changed.json).toMatchObject({
      name: "Ada",
      timeZone: "Europe/Paris",
      nudgesEnabled: true,
      appearance: { theme: "light", motion: "reduce", pace: null }
    })
    expect((await patch({ nudgeTime: "25:00" })).status).toBe(422)
    expect(await patch({ timeZone: "Mars/Olympus" })).toMatchObject({
      status: 422,
      json: { _tag: "TextRejected", field: "timeZone" }
    })
    expect((await page("/api/settings")).json).toEqual(changed.json)
  })

  it("mint a personal token after a fresh sign-in, show it once, list it without it, and revoke it", async () => {
    const { device, page } = appForTest()
    const mint = (body: unknown, stale = false) => page("/api/tokens", { method: "POST", body, stale })
    const asked = { name: "My laptop", agent: "claude_code", scopes: ["tutor:read"] }
    expect(await mint(asked, true)).toMatchObject({
      status: 403,
      json: { _tag: "StepUpRequired", reason: "token", maxAgeSeconds: 600 }
    })
    expect((await mint({ ...asked, name: "" })).status).toBe(422)
    // What a token may do is always said, and managing the account is never among it here.
    expect((await mint({ name: "x" })).status).toBe(422)
    expect((await mint({ name: "x", scopes: ["tutor:manage"] })).status).toBe(422)
    const minted = await mint(asked)
    expect(minted).toMatchObject({
      status: 201,
      json: { name: "My laptop", agent: "claude_code", scopes: ["tutor:read"], expiresAt: expect.any(String) }
    })
    const { lastFour, token, tokenId } = minted.json
    expect(token).toMatch(/^stp_/)
    expect(lastFour).toBe(token.slice(-4))
    expect(await device(token, "/api/whoami")).toMatchObject({ status: 200, json: { client: "personal" } })

    const listed = await page("/api/tokens")
    expect(listed.raw).not.toContain(token)
    expect(listed.json.tokens).toEqual([expect.objectContaining({ tokenId, lastFour })])
    const revoke = () => page(`/api/tokens/${tokenId}`, { method: "DELETE" })
    expect(await revoke()).toMatchObject({ status: 204, raw: "" })
    expect(await revoke()).toMatchObject({ status: 404, json: { _tag: "UnknownToken" } })
    expect((await page("/api/tokens")).json.tokens).toEqual([])
    expect((await device(token, "/api/whoami")).status).toBe(401)
  })

  it("keep the learner's Anthropic key sealed, and never answer with any of it", async () => {
    const { page } = appForTest()
    const path = "/api/keys/anthropic"
    const save = (key: string, stale = false) => page(path, { method: "PUT", body: { key }, stale })
    expect((await page(path)).json).toEqual({ configured: false, lastFour: null, updatedAt: null })
    expect(await save(KEY, true)).toMatchObject({ status: 403, json: { _tag: "StepUpRequired", reason: "key" } })
    const refused = await save(`sk-proj-${"z".repeat(40)}`)
    expect(refused.status).toBe(422)
    expect(refused.raw).not.toContain("zzzz")
    const saved = await save(KEY)
    expect(saved).toMatchObject({ status: 200, json: { configured: true, lastFour: "TAIL" } })
    const status = await page(path)
    expect(status.json).toEqual(saved.json)
    for (const { raw } of [saved, status]) expect(raw).not.toContain("sk-ant")
    expect((await page(path, { method: "DELETE" })).status).toBe(204)
    expect((await page(path)).json).toMatchObject({ configured: false })
  })

  it("delete the account after a fresh sign-in, with seven days to undo it", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW })
    const { page } = appForTest()
    const active = { status: "active", deleteAfter: null }
    expect((await page("/api/account/status")).json).toEqual(active)
    const remove = (stale = false) => page("/api/account/delete", { method: "POST", stale })
    expect(await remove(true)).toMatchObject({ status: 403, json: { _tag: "StepUpRequired", reason: "delete" } })
    const deleting = await remove()
    expect(deleting.json).toEqual({ status: "deleting", deleteAfter: "2026-12-26T12:00:00.000Z" })
    expect((await page("/api/account/status")).json).toEqual(deleting.json)
    expect((await page("/api/account/delete/undo", { method: "POST" })).json).toEqual(active)
  })

  it("turn reminders off from the link in the mail that brings one, with no sign-in, and nothing else", async () => {
    const { ask, learnerFor, page, runtime } = appForTest()
    await page("/api/settings", { method: "PATCH", body: { nudgesEnabled: true } })
    const { learnerId } = await learnerFor("ada")
    const mail: Array<MailMessage> = []
    const reminder = { dedupeKey: "r1", learnerId, dueAt: "2026-12-19T08:00:00.000Z", dueCount: 3 }
    await runtime.runPromise(
      NotificationsConsumer(batchOf([{ _tag: "ReviewDue", ...reminder }]).stream).pipe(
        Effect.provideService(Mailer, { send: (message) => Effect.sync(() => void mail.push(message)) }),
        Effect.provideService(NotificationStore, tableBackend(new KvTable(nodeSql())))
      )
    )
    const link = /<(.+)>/.exec(mail[0]?.headers?.["List-Unsubscribe"] ?? "")?.[1] ?? ""
    expect(link).toContain(`${ORIGIN}/api/unsubscribe?token=`)
    expect(mail[0]?.text).toContain(link)
    expect((await ask(`${link}x`, { headers: { "sec-fetch-site": "none" } })).status).toBe(400)
    expect((await page("/api/settings")).json.nudgesEnabled).toBe(true)
    const clicked = await ask(link, {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" }
    })
    expect(clicked.status).toBe(200)
    expect(clicked.raw).toContain("Reminders are off")
    expect((await page("/api/settings")).json).toMatchObject({ nudgesEnabled: false, timeZone: "UTC" })
  })
})
