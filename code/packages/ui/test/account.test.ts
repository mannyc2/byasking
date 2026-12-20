import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { light } from "@tutor/design-system/tokens"
import { DateTime, Effect, Layer, Redacted, Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import * as logic from "../src/account.logic.ts"
import * as accountNative from "../src/account.native.ts"
import * as accountWeb from "../src/account.web.ts"
import { confirmDialog } from "../src/logic.ts"

/** Decision 14: two values joined by a separator, as `pnpm lint` finds it in source. */
const SEPARATOR = /\S\s+(·|•|\||\/|—|–|-)\s+\S/

// Half past one in the morning in Athens, which is still the day before in UTC.
const now = DateTime.makeZonedUnsafe("2026-12-18T23:30:00Z", { timeZone: "Europe/Athens" })
const later = (parts: Partial<DateTime.DateTime.PartsForMath>) => DateTime.add(now, parts)

describe("the account components", () => {
  it("have the same names on the web and on iOS", () => {
    expect(Object.keys(accountNative).sort()).toEqual(Object.keys(accountWeb).sort())
    expect(Object.keys(accountWeb)).toHaveLength(17)
  })
})

describe("AgeGate", () => {
  const date = (year: number, month: number, day: number) => ({ year, month, day })
  const check = (value: string, minAge = 13, at = now) => logic.checkAge({ value, now: at, minAge })._tag

  it("reads a whole date, and only one that exists", () => {
    expect(logic.parseBirthDate("2009-04-17")).toEqual(date(2009, 4, 17))
    expect(logic.parseBirthDate(" 2009/4/7 ")).toEqual(date(2009, 4, 7))
    expect(logic.parseBirthDate("2009-02-30")).toBeUndefined()
    expect(logic.parseBirthDate("2009-13-01")).toBeUndefined()
    expect(logic.parseBirthDate("17/04/2009")).toBeUndefined()
    expect(logic.parseBirthDate("")).toBeUndefined()
  })

  it("knows which years have a 29 February", () => {
    expect(["2024-02-29", "2000-02-29", "2023-02-29", "1900-02-29"].map(logic.parseBirthDate)).toEqual([
      date(2024, 2, 29),
      date(2000, 2, 29),
      undefined,
      undefined
    ])
  })

  it("counts a year from the birthday itself, not the day before", () => {
    const birth = date(2013, 12, 19)
    expect(logic.ageOn(birth, date(2026, 12, 18))).toBe(12)
    expect(logic.ageOn(birth, date(2026, 12, 19))).toBe(13)
    expect(logic.ageOn(birth, date(2026, 11, 30))).toBe(12)
  })

  it("makes someone born on 29 February a year older on 1 March in other years", () => {
    const leapling = date(2012, 2, 29)
    expect(logic.ageOn(leapling, date(2025, 2, 28))).toBe(12)
    expect(logic.ageOn(leapling, date(2025, 3, 1))).toBe(13)
    expect(logic.ageOn(leapling, date(2024, 2, 29))).toBe(12)
    expect(logic.ageOn(leapling, date(2028, 2, 29))).toBe(16)
  })

  it("goes by the learner's own day, where UTC is still on the day before", () => {
    // It's 19 December in Athens and 18 December in UTC: a 13th birthday on the 19th has come.
    expect(logic.todayOf(now)).toEqual(date(2026, 12, 19))
    expect(check("2013-12-19")).toBe("Passed")
    expect(check("2013-12-20")).toBe("Blocked")
  })

  it("asks again for what isn't a date of birth, and blocks under the minimum age", () => {
    expect([check(""), check("nonsense"), check("2027-01-01"), check("1890-01-01")]).toEqual([
      "Invalid",
      "Invalid",
      "Invalid",
      "Invalid"
    ])
    expect(check("2010-12-19", logic.minimumAges.eu)).toBe("Passed")
    expect(check("2010-12-20", logic.minimumAges.eu)).toBe("Blocked")
    expect(logic.minimumAges).toEqual({ us: 13, uk: 13, eu: 16, other: 13 })
  })

  it("moves a date between the web's field and the typed form without losing a day", () => {
    const field = logic.fieldDate("2012-02-29")
    expect(field === null ? null : DateTime.formatIso(field)).toBe("2012-02-29T00:00:00.000Z")
    expect(logic.fromFieldDate(field)).toBe("2012-02-29")
    expect([logic.fieldDate(""), logic.fromFieldDate(null)]).toEqual([null, ""])
  })

  it("can't go on until something is typed, and fills in nothing itself", () => {
    const gate = (value: string) =>
      logic.continueButton({ key: "k", state: { _tag: "Asking" }, value, minAge: 13, onType: () => 0, onContinue: 1 })
    expect([gate("").disabled, gate("2009-04-17").disabled]).toEqual([true, false])
  })
})

describe("ConsentScreen", () => {
  const consent = (o: Partial<logic.ConsentScreenOptions<string>> = {}) =>
    logic.consentView({
      request: "connect",
      state: { _tag: "Idle" },
      clientId: "https://claude.ai/oauth/metadata.json",
      redirectUri: "https://claude.ai/api/callback",
      scopes: ["tutor:write", "tutor:read"],
      onApprove: "approve",
      onDeny: "deny",
      ...o
    })

  it("names the app by the host of its client_id, in plain words for what it may do", () => {
    expect(consent()).toEqual({
      _tag: "Ready",
      clientHost: "claude.ai",
      redirectHost: "claude.ai",
      warnings: [],
      scopes: ["See your courses and levels", "Record checks and sessions"]
    })
  })

  it("can't be fooled by a name in the path, a look-alike subdomain or a look-alike letter", () => {
    const host = (clientId: string) => {
      const view = consent({ clientId })
      return view._tag === "Ready" ? view.clientHost : view.reason
    }
    expect(host("https://evil.example/claude.ai")).toBe("evil.example")
    expect(host("https://claude.ai.evil.example/meta")).toBe("claude.ai.evil.example")
    expect(host("https://user:pass@evil.example/")).toBe("evil.example")
    // A Cyrillic "с" shows as punycode, not as the Latin letter it imitates.
    expect(host("https://\u0441laude.ai/meta")).toMatch(/^xn--/)
    expect(host("https://CLAUDE.AI/meta")).toBe("claude.ai")
  })

  it("warns about a program on this computer and an app that registered itself", () => {
    const loopback = consent({ redirectUri: "http://127.0.0.1:33418/callback", registered: true, clientId: "c_81f2" })
    expect(loopback).toMatchObject({ clientHost: undefined, redirectHost: "127.0.0.1:33418" })
    expect(loopback._tag === "Ready" ? loopback.warnings : []).toEqual(["registered", "loopback"])
    expect(logic.isLoopback("http://localhost:8080/cb")).toBe(true)
    expect(logic.isLoopback("http://[::1]:8080/cb")).toBe(true)
    expect(logic.isLoopback("https://localhost.evil.example/cb")).toBe(false)
  })

  it("shows nothing to approve for a request it can't trust", () => {
    const tags = [
      consent({ clientId: "http://claude.ai/meta" }),
      consent({ clientId: "claude" }),
      consent({ redirectUri: "http://evil.example/cb" }),
      consent({ redirectUri: "javascript:alert(1)" }),
      consent({ scopes: [] }),
      consent({ state: { _tag: "BadRequest", reason: "Unknown client" } })
    ].map(({ _tag }) => _tag)
    expect(new Set(tags)).toEqual(new Set(["BadRequest"]))
  })

  it("asks once: both buttons rest while approving", () => {
    const { approve, deny } = logic.consentActions({
      request: "stepUp",
      state: { _tag: "Approving" },
      clientId: "https://claude.ai/meta",
      redirectUri: "https://claude.ai/cb",
      scopes: ["tutor:manage"],
      onApprove: "approve",
      onDeny: "deny"
    })
    expect([approve.label, approve.disabled, deny.disabled, approve.emphasis]).toEqual([
      "Approving",
      true,
      true,
      "primary"
    ])
    expect(logic.consentTitle("stepUp", "claude.ai")).toBe("Give claude.ai more access?")
    expect(logic.accessWords(["tutor:manage"])).toEqual(["Delete courses and export data"])
  })
})

describe("signing in", () => {
  const form = (state: logic.SignInState, email = "ada@example.com") =>
    logic.signInForm({ key: "k", state, email, now, onType: () => "type", onSubmit: "send" })

  it("sends a link only for something like an address, and not twice", () => {
    expect(["ada@example.com", "ada@example", "ada example.com", ""].map(logic.looksLikeEmail)).toEqual([
      true,
      false,
      false,
      false
    ])
    expect(form({ _tag: "Idle" }).submit.disabled).toBe(false)
    expect(form({ _tag: "Idle" }, "ada").submit.disabled).toBe(true)
    expect(form({ _tag: "Sending" }).submit).toMatchObject({ label: "Sending link", disabled: true })
    expect(form({ _tag: "Sending" }).field.onSubmit?.()).toBeUndefined()
  })

  it("waits out a limit, then sends again", () => {
    expect(form({ _tag: "Limited", retryAt: later({ minutes: 4 }) }).submit.disabled).toBe(true)
    expect(form({ _tag: "Limited", retryAt: later({ minutes: -1 }) }).submit.disabled).toBe(false)
    expect(form({ _tag: "Failed", message: "That didn't send." }).field.error).toBe("That didn't send.")
  })

  it("lets the learner resend once the wait is over, and says where the link went", () => {
    const state = (minutes: number) => ({ _tag: "ResendLater" as const, until: later({ minutes }) })
    expect([logic.canResend({ now, state: state(2) }), logic.canResend({ now, state: state(-2) })]).toEqual([
      false,
      true
    ])
    expect(logic.checkEmailWords({ email: "ada@example.com" }).body).toContain("for 10 minutes")
  })

  it("offers a new link on every dead end, at once where the page can send one", () => {
    const action = (state: logic.MagicLinkState, onSendNew?: string) =>
      logic.landingAction({ state, signInHref: "/sign-in", onSendNew })?._tag
    expect(action({ _tag: "SigningIn" })).toBeUndefined()
    expect(action({ _tag: "Expired" }, "send")).toBe("Press")
    expect([action({ _tag: "Expired" }), action({ _tag: "Used" }), action({ _tag: "OtherDevice" })]).toEqual([
      "Link",
      "Link",
      "Link"
    ])
  })

  it("asks for a fresh sign-in with one primary, and makes trying again plain", () => {
    const send = (state: logic.StepUpState) =>
      logic.stepUpSend({ key: "k", reason: "delete", email: "a@b.co", state, onSend: "send", onClose: "close" })
    expect(send({ _tag: "Idle" })).toMatchObject({ label: "Send link", emphasis: "primary" })
    expect(send({ _tag: "Failed", message: "No" })).toEqual({ label: "Try again", onPress: "send" })
    expect(logic.stepUpWords({ email: "ada@example.com", reason: "token" }).how).toContain("ada@example.com")
  })

  it("takes a device code as eight letters and digits, typed or pasted", () => {
    expect(logic.codeCharacters("wdjb-mjht")).toBe("WDJBMJHT")
    const enter = (typed: string, state: logic.DeviceCodeState = { _tag: "Waiting" }) =>
      logic.enterParts({ side: "enter", key: "k", state, typed, onType: (v) => v, onSubmit: "go" })
    expect([enter("WDJB").submit.disabled, enter("WDJB-MJHT").submit.disabled]).toEqual([true, false])
    expect(enter("WDJBMJHT", { _tag: "Expired" }).field.error).toContain("expired")
  })
})

describe("the settings tabs", () => {
  const grant = (state: logic.AccessState): logic.AgentGrant => ({
    key: "g1",
    agent: "claude_code",
    host: "claude.ai",
    scopes: ["tutor:read", "tutor:write"],
    lastUsed: later({ hours: -3 }),
    state
  })
  const agents = (state: logic.AccessState, confirming: string | null = "g1") =>
    logic.revokeGrant({
      key: "agents",
      now,
      grants: [grant(state)],
      confirming,
      onRevoke: (key) => key,
      onConfirm: "confirm",
      onCancel: "cancel"
    })

  it("revokes an agent only after a danger confirm, and keeps the row's own button ink", () => {
    expect(confirmDialog(agents("Active")).confirm.emphasis).toBe("danger")
    expect(agents("Active").title).toBe("Revoke access for Claude Code?")
    expect(agents("Revoking").working).toBe("Revoking")
    expect([agents("Revoked").open, agents("Active", null).open]).toEqual([false, false])
    expect(logic.revokeButton({ key: "g1", state: "Active" }, (key) => key)?.emphasis).toBeUndefined()
    expect(logic.revokeButton({ key: "g1", state: "Revoked" }, (key) => key)).toBeUndefined()
  })

  const tokens = (state: logic.TokensState, name = "laptop"): logic.TokensOptions<string> => ({
    key: "tokens",
    now,
    state,
    name,
    scope: "read",
    copied: false,
    tokens: [],
    confirming: null,
    onName: (n) => n,
    onScope: (s) => s,
    onCreate: "create",
    onCopy: "copy",
    onDismiss: "dismiss",
    onRevoke: (key) => key,
    onConfirm: "confirm",
    onCancel: "cancel"
  })

  it("shows a token's secret once, and only while it's being shown", () => {
    const secret = Redacted.make("tt_live_4f2a9c")
    expect(logic.shownOnce(tokens({ _tag: "ShownOnce", secret }))?.command.command).toBe("tt_live_4f2a9c")
    expect(logic.shownOnce(tokens({ _tag: "Dismissed" }))).toBeUndefined()
    expect(logic.tokensStatus({ state: { _tag: "ShownOnce", secret } })).toContain(logic.onceWords)
    expect(JSON.stringify({ secret })).not.toContain("4f2a9c")
    expect(logic.tokensForm(tokens({ _tag: "Idle" }, " ")).create.disabled).toBe(true)
    expect(confirmDialog(logic.revokeToken(tokens({ _tag: "Idle" }))).confirm.emphasis).toBe("danger")
  })

  const deletion = (state: logic.DeleteAccountState): logic.DeleteAccountOptions<string> => ({
    key: "delete",
    now,
    state,
    email: "ada@example.com",
    onDelete: "delete",
    onConfirm: "confirm",
    onCancel: "cancel",
    onUndo: "undo",
    onSendLink: "send"
  })

  it("deletes the account after a danger confirm, with a date to change one's mind by", () => {
    const confirm = logic.deleteConfirm(deletion({ _tag: "Confirming" }))
    expect(confirm).toMatchObject({ open: true, losses: logic.consequences, confirm: "Delete account" })
    expect(confirm.recovery).toBe("You can cancel until 18 January 2027. After that it can't be undone.")
    expect(confirmDialog(confirm).confirm.emphasis).toBe("danger")
    expect(logic.deleteButton(deletion({ _tag: "Idle" })).emphasis).toBeUndefined()
  })

  it("asks for a fresh sign-in first when it needs one, and undoes a scheduled deletion", () => {
    const stepUp = logic.deleteStepUp(deletion({ _tag: "StepUpRequired", stepUp: { _tag: "Sent" } }))
    expect(stepUp).toMatchObject({ open: true, reason: "delete", state: { _tag: "Sent" } })
    expect(logic.deleteStepUp(deletion({ _tag: "Idle" })).open).toBe(false)
    const scheduled = deletion({ _tag: "Scheduled", purgeAt: later({ days: 30 }) })
    expect(logic.deleteStatus(scheduled)).toBe("Your account will be deleted on 18 January 2027.")
    expect(logic.undoButton(scheduled)).toMatchObject({ label: "Cancel deletion", emphasis: "primary" })
    expect(logic.deleteStatus(deletion({ _tag: "Undone" }))).toBe(logic.undoneWords)
  })

  it("prepares an export once an hour, and links to it until it expires", () => {
    const action = (state: logic.DataExportState) => logic.exportAction({ now, state, onStart: "start" })
    expect(action({ _tag: "Ready", url: "https://x.example/e.zip", expiresAt: later({ days: 1 }) })._tag).toBe(
      "Download"
    )
    const limited = (minutes: number) => action({ _tag: "Limited", until: later({ minutes }) })
    expect([limited(40), limited(-1)].map((a) => (a._tag === "Start" ? a.press.disabled : null))).toEqual([true, false])
    expect(logic.exportStatus({ _tag: "Expired" })).toBe("The download link has expired")
  })

  it("reads a time of day however it's typed", () => {
    expect(["8:30", "08:30", "0830", "23:59", "24:00", "8:60", "eight"].map(logic.normalizeClock)).toEqual([
      "08:30",
      "08:30",
      "08:30",
      "23:59",
      undefined,
      undefined,
      undefined
    ])
    expect([logic.clockProblem("08:30"), logic.clockProblem("")]).toEqual([undefined, "Type a time, such as 08:30."])
  })

  it("keeps the pace on a step inside its range, and starts light", () => {
    expect([100, 160, 250, 262, 263, 999].map(logic.clampPace)).toEqual([150, 150, 250, 250, 275, 400])
    expect([logic.nearestPreset(225), logic.nearestPreset(260), logic.nearestPreset(390)]).toEqual([200, 250, 400])
    expect(logic.wordDelayMs(250)).toBe(240)
    const theme = logic.themeGroup({
      key: "a",
      wpm: 250,
      motion: "device",
      onTheme: (t) => t,
      onPace: String,
      onMotion: (m) => m
    })
    expect(theme.value).toBe("light")
  })

  it("says a time zone as people do, and never offers one twice", () => {
    expect(["Europe/Athens", "America/Argentina/Buenos_Aires", "UTC"].map(logic.zoneWords)).toEqual([
      "Athens time",
      "Buenos Aires time",
      "UTC"
    ])
    const zone = logic.profileZone({
      key: "p",
      state: { _tag: "Idle" },
      name: "Ada",
      email: "ada@example.com",
      timeZone: "Europe/Athens",
      zones: ["Europe/Athens", "Europe/London"],
      onName: (n) => n,
      onSave: "save",
      onTimeZone: (z) => z
    })
    expect(zone.readings.map(({ value }) => value)).toEqual(["Europe/Athens", "Europe/London"])
    expect(zone.lead).toBe("Your days follow")
  })

  it("never puts a saved key back in the field: only its last four", () => {
    const key = (state: logic.TutorKeyState) => ({
      key: "key",
      state,
      value: Redacted.make("sk-ant-typed-earlier"),
      onUpdate: () => "update",
      onSave: "save",
      onReplace: "replace",
      onRemove: "remove"
    })
    const saved = logic.tutorKeyField(key({ _tag: "Saved", lastFour: "4f2a" }))
    expect(Redacted.value(saved.value)).toBe("")
    expect(saved.saved?.ending).toBe("4f2a")
    expect(logic.tutorKeyAction(key({ _tag: "Saved", lastFour: "4f2a" }))).toEqual({
      label: "Remove key",
      onPress: "remove"
    })
    expect(logic.tutorKeyField(key({ _tag: "Invalid", reason: "Revoked" })).error).toBe("Revoked")
  })
})

describe("the mails", () => {
  const hostile = '<img src=x onerror="alert(1)">'
  const nudge: logic.NudgeEmailOptions = {
    due: 5,
    overdue: 2,
    reviews: [
      { key: "a", skill: hostile, course: "Plato & Meno" },
      { key: "b", skill: "Recollection", course: "Plato's Meno" },
      { key: "c", skill: "Layers", course: "Effect 4" },
      { key: "d", skill: "Not listed", course: "Effect 4" }
    ],
    openUrl: "https://tutor.example/today",
    unsubscribeUrl: 'https://tutor.example/nudges/off?t=a"onmouseover="x'
  }
  const textOf = (html: string) => html.replace(/<[^>]*>/g, " ")

  it("escape every word and address, and leave out a link that isn't http or https", () => {
    const html = logic.renderNudgeEmailHtml(nudge)
    expect(html).not.toContain(hostile)
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;")
    expect(html).toContain("Plato &amp; Meno")
    expect(html).not.toContain('"onmouseover')
    const bad = logic.renderMagicLinkEmailHtml({ link: "javascript:alert(1)" })
    expect(bad).not.toContain("javascript:")
    expect(logic.renderMagicLinkEmailText({ link: "javascript:alert(1)" })).not.toContain("javascript:")
  })

  it("style inline from the light theme's tokens, with no stylesheet to lose", () => {
    const html = logic.renderMagicLinkEmailHtml({ link: "https://tutor.example/auth?token=abc&next=%2Ftoday" })
    expect(html).not.toMatch(/<style|<link|<script/i)
    expect(html).toContain(light.neutral.ground)
    expect(html).toContain(light.neutral.action)
    expect(html).toContain('href="https://tutor.example/auth?token=abc&amp;next=%2Ftoday"')
    expect(textOf(html)).toContain("The link works once, for 10 minutes.")
  })

  it("say the same in plain text, list three reviews, and join no values with a separator", () => {
    const text = logic.renderNudgeEmailText(nudge)
    expect(text.split("\n").slice(0, 6)).toEqual([
      "5 reviews are due, 2 of them overdue.",
      "",
      `${hostile}, in Plato & Meno`,
      "Recollection, in Plato's Meno",
      "Layers, in Effect 4",
      "And 2 more."
    ])
    for (const mail of [
      text,
      textOf(logic.renderNudgeEmailHtml(nudge)),
      logic.renderMagicLinkEmailText({ link: "https://tutor.example/a" }),
      textOf(logic.renderMagicLinkEmailHtml({ link: "https://tutor.example/a" }))
    ]) {
      for (const line of mail.split("\n")) expect(line).not.toMatch(SEPARATOR)
    }
    expect(logic.nudgeEmail({ ...nudge, due: 1, overdue: 0 }).subject).toBe("One review is due")
  })
})

const Sent = UiSchema.TaggedEnum({ Pressed: { what: Schema.String } })
type Sent = typeof Sent.Type
const said = (what: string): Sent => Sent.Pressed({ what })
const page = { name: "AccountPage", model: Schema.Struct({ last: Schema.String }), message: Sent }

/** A page around one component, which says what was pressed last. */
const onWeb = (draw: (h: Html.H<Sent>) => View.Content<Sent, never>) =>
  Html.component(page).make({
    init: () => ({ last: "nothing yet" }),
    update: (_, { what }) => ({ last: what }),
    view: (h, { last }) => h.div.children(draw(h), h.output.children(`Last pressed ${last}`))
  })

const consentOptions: logic.ConsentScreenOptions<Sent> = {
  request: "connect",
  state: { _tag: "Idle" },
  clientId: "https://claude.ai/oauth/metadata.json",
  redirectUri: "http://localhost:33418/callback",
  scopes: ["tutor:read"],
  onApprove: said("approve"),
  onDeny: said("deny")
}

describe("on the web", () => {
  const inBrowser = Effect.provide(TestHost.layer())

  it.effect("the consent page names the checked host, warns, and approves", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(
        onWeb((h) => accountWeb.ConsentScreen(h, consentOptions)),
        {}
      )
      const text = play.root.text()
      expect(text).toContain("Connect claude.ai to your tutor?")
      expect(text).toContain(logic.warningWords.loopback)
      expect(text).not.toMatch(SEPARATOR)
      yield* play.click(HtmlLocator.role("button", { name: "Approve" }))
      yield* play.expect(Locator.text("Last pressed approve")).toExist()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("a token's secret is drawn once, and the list shows only its last four", () =>
    Effect.gen(function* () {
      const tokens = (state: logic.TokensState): logic.TokensOptions<Sent> => ({
        key: "tokens",
        now,
        state,
        name: "laptop",
        scope: "write",
        copied: false,
        tokens: [
          {
            key: "t1",
            name: "laptop",
            lastFour: "9c1e",
            scope: "write",
            created: later({ days: -40 }),
            lastUsed: null,
            state: "Active"
          }
        ],
        confirming: null,
        onName: said,
        onScope: said,
        onCreate: said("create"),
        onCopy: said("copy"),
        onDismiss: said("dismiss"),
        onRevoke: said,
        onConfirm: said("confirm"),
        onCancel: said("cancel")
      })
      const secret = "tt_live_0123456789abcdef9c1e"
      const shown = yield* HtmlPlay.make(
        onWeb((h) => accountWeb.Tokens(h, tokens({ _tag: "ShownOnce", secret: Redacted.make(secret) }))),
        {}
      )
      expect(shown.root.text()).toContain(secret)
      expect(shown.root.text()).toContain(logic.onceWords)
      yield* shown.click("Done")
      yield* shown.expect(Locator.text("Last pressed dismiss")).toExist()
      const hidden = yield* HtmlPlay.make(
        onWeb((h) => accountWeb.Tokens(h, tokens({ _tag: "Dismissed" }))),
        {}
      )
      expect(hidden.root.text()).not.toContain(secret)
      expect(hidden.root.text()).toContain("9c1e")
      yield* hidden.click("Revoke")
      yield* hidden.expect(Locator.text("Last pressed t1")).toExist()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("the age gate starts empty, and every view draws with no separator", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(
        onWeb((h) =>
          accountWeb.AgeGate(h, {
            key: "age",
            state: { _tag: "Asking" },
            value: "",
            minAge: 13,
            onType: said,
            onContinue: said("continue")
          })
        ),
        {}
      )
      // Empty, with the browser told not to fill it either.
      const input = play.root.get(Locator.tag("input"))
      expect(input).toMatchObject({ attrs: { autocomplete: "off" } })
      expect(input).not.toMatchObject({ props: { value: expect.stringMatching(/\d/) } })
      yield* play.expect(HtmlLocator.role("button", { name: "Continue" })).toHaveAttributes({ "aria-disabled": "true" })
      const mail = yield* HtmlPlay.make(
        onWeb((h) => accountWeb.MagicLinkEmail(h, { link: "https://tutor.example/auth?token=abc" })),
        {}
      )
      expect(mail.root.text()).toContain("The link works once, for 10 minutes.")
      expect(mail.root.text()).not.toMatch(SEPARATOR)
    }).pipe(Effect.scoped, inBrowser)
  )
})

const onPhone = (draw: (h: Native.Tags<Sent>) => Native.NoTextInput<Sent, never>) =>
  Native.component(page).make({
    init: () => ({ last: "nothing yet" }),
    update: (_, { what }) => ({ last: what }),
    view: (h, { last }) => h.view.children(draw(h), h.text.children(`Last pressed ${last}`))
  })

describe("on iOS", () => {
  const phone = Effect.provide(Layer.merge(TestHost.layer(), TestDevice.layer("ios")))
  const named = (name: string) =>
    Locator.make(`view named ${name}`, (root) =>
      Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
    )
  const press = { x: 0, y: 0 }

  it.effect("the consent page approves with a press, as on the web", () =>
    Effect.gen(function* () {
      const play = yield* Play.make(
        onPhone((h) => accountNative.ConsentScreen(h, consentOptions)),
        {}
      )
      expect(play.root.text()).toContain("Connect claude.ai to your tutor?")
      yield* play.fire(named("Deny"), "press", press)
      yield* play.expect(Locator.text("Last pressed deny")).toExist()
    }).pipe(Effect.scoped, phone)
  )

  it.effect("the age gate is a typed date, checked as the web's is", () =>
    Effect.gen(function* () {
      const play = yield* Play.make(
        onPhone((h) =>
          accountNative.AgeGate(h, {
            key: "age",
            state: { _tag: "Asking", problem: "That isn't a date." },
            value: "2013-02-30",
            minAge: 13,
            onType: said,
            onContinue: said("continue")
          })
        ),
        {}
      )
      expect(play.root.text()).toContain("That isn't a date.")
      yield* play.fire(named("Continue"), "press", press)
      yield* play.expect(Locator.text("Last pressed continue")).toExist()
    }).pipe(Effect.scoped, phone)
  )

  it.effect("deleting asks for a fresh sign-in in its own dialog", () =>
    Effect.gen(function* () {
      const play = yield* Play.make(
        onPhone((h) =>
          accountNative.DeleteAccount(h, {
            key: "delete",
            now,
            state: { _tag: "StepUpRequired", stepUp: { _tag: "Idle" } },
            email: "ada@example.com",
            onDelete: said("delete"),
            onConfirm: said("confirm"),
            onCancel: said("cancel"),
            onUndo: said("undo"),
            onSendLink: said("send")
          })
        ),
        {}
      )
      expect(play.root.text()).toContain("Deleting your account needs a sign-in from the last few minutes")
      yield* play.fire(named("Send link"), "press", press)
      yield* play.expect(Locator.text("Last pressed send")).toExist()
    }).pipe(Effect.scoped, phone)
  )
})
