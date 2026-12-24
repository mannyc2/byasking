import { describe, expect, it } from "@effect/vitest"
import { Effect, Option, Redacted } from "effect"
import { LearnerId } from "@tutor/domain"
import { errorCode, magicLinkMail, Mailer, reviewsDueMail, UnsubscribeTokens } from "../src/mail.ts"
import { test } from "../../../packages/domain/test/effectTest.ts"

const codedError = (code: string) => Object.assign(new Error("send failed"), { code })
const mail = magicLinkMail("learner@example.org", "https://t.example/auth/x")
const unsubscribeUrl = "https://t.example/api/unsubscribe?token=abc"

describe("mail through the send_email binding", () => {
  test("sends one plain-text message from the sender to the learner with the link", function* () {
    const sent: Array<unknown> = []
    const mailer = Mailer.make("tutor@mail.example.com", (message) => Effect.sync(() => sent.push(message)))
    yield* mailer.send(mail)
    expect(sent).toEqual([{ from: "tutor@mail.example.com", ...mail }])
    expect(mail.text).toContain("https://t.example/auth/x")
  })

  test("fails with the binding's error code, not the address", function* () {
    const mailer = Mailer.make("tutor@mail.example.com", () =>
      Effect.fail({ cause: codedError("E_RECIPIENT_PLAN_RESTRICTED") })
    )
    const error = yield* Effect.flip(mailer.send(mail))
    expect(error.code).toBe("E_RECIPIENT_PLAN_RESTRICTED")
    expect(JSON.stringify(error) + error.message).not.toContain("learner@example.org")
  })

  it("names errors without a code", () => {
    expect(errorCode(new TypeError("no recipient"))).toBe("E_TYPE_ERROR")
    expect(errorCode("boom")).toBe("E_UNKNOWN")
    expect(errorCode(codedError("E_DAILY_LIMIT_EXCEEDED"))).toBe("E_DAILY_LIMIT_EXCEEDED")
  })

  it("counts due skills in words a person would use", () => {
    expect(reviewsDueMail("a@b.test", 1, "https://t.example", { unsubscribeUrl }).subject).toBe(
      "One skill is due for review"
    )
    expect(reviewsDueMail("a@b.test", 4, "https://t.example", { unsubscribeUrl }).subject).toBe(
      "4 skills are due for review"
    )
  })
})

describe("the designed mails", () => {
  it("send a sign-in link as HTML and as text, the link in both", () => {
    expect(mail.subject).toBe("Your sign-in link for Socratic tutor")
    expect(mail.html).toContain('href="https://t.example/auth/x"')
    expect(mail.html).toMatch(/^<!doctype html>/i)
    expect(mail.text).toContain("The link works once, for 10 minutes.")
    expect(mail.text).not.toContain("<")
  })

  it("leave out a link that isn't a web address", () => {
    const sneaky = magicLinkMail("a@b.test", "javascript:alert(1)")
    expect(`${sneaky.html}${sneaky.text}`).not.toContain("javascript:")
  })

  it("list the oldest reviews, and offer one-click unsubscribe to people and to mail clients", () => {
    const reviews = [
      { key: "1", skill: "Truth tables", course: "Logic" },
      { key: "2", skill: "Proofs", course: "Logic" },
      { key: "3", skill: "Sets", course: "Logic" },
      { key: "4", skill: "Relations", course: "Logic" }
    ]
    const due = reviewsDueMail("a@b.test", 5, "https://t.example/today", { overdue: 2, reviews, unsubscribeUrl })
    expect(due.text).toContain("5 reviews are due, 2 of them overdue.")
    expect(due.text).toContain("Truth tables, in Logic")
    expect(due.text).not.toContain("Relations")
    expect(due.text).toContain("And 2 more.")
    expect(due.html).toContain("Truth tables")
    expect(due.html).toContain('href="https://t.example/api/unsubscribe?token=abc"')
    expect(due.headers).toEqual({
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"
    })
    const sneaky = reviewsDueMail("a@b.test", 1, "https://t.example", { unsubscribeUrl: "javascript:alert(1)" })
    expect(sneaky.headers).toBeUndefined()
  })
})

describe("unsubscribe tokens", () => {
  const ada = LearnerId.make("lrn_0123456789abcdef0123456789abcdef")
  const tokens = (secret: string) => UnsubscribeTokens.layer(Redacted.make(secret))

  it.effect("name the learner they were signed for, and nobody else", () =>
    Effect.gen(function* () {
      const { sign, verify } = yield* UnsubscribeTokens
      const token = yield* sign(ada)
      expect(token.startsWith(`${ada}.`)).toBe(true)
      expect(yield* verify(token)).toEqual(Option.some(ada))
      const other = "lrn_fedcba9876543210fedcba9876543210"
      for (const forged of [`${other}${token.slice(ada.length)}`, `${token}x`, token.slice(0, -2), "", ".", ada]) {
        expect(yield* verify(forged)).toEqual(Option.none())
      }
    }).pipe(Effect.provide(tokens("unsubscribe-test-secret")))
  )

  test("don't open under another secret", function* () {
    const token = yield* Effect.flatMap(UnsubscribeTokens, ({ sign }) => sign(ada)).pipe(
      Effect.provide(tokens("one secret"))
    )
    const verified = yield* Effect.flatMap(UnsubscribeTokens, ({ verify }) => verify(token)).pipe(
      Effect.provide(tokens("another secret"))
    )
    expect(verified).toEqual(Option.none())
  })
})
