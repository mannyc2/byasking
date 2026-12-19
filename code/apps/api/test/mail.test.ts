import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { errorCode, magicLinkMail, Mailer, reviewsDueMail } from "../src/mail.ts"

const codedError = (code: string) => Object.assign(new Error("send failed"), { code })
const mail = magicLinkMail("learner@example.org", "https://t.example/auth/x")

describe("mail through the send_email binding", () => {
  it.effect("sends one plain-text message from the sender to the learner with the link", () =>
    Effect.gen(function* () {
      const sent: Array<unknown> = []
      const mailer = Mailer.make("tutor@mail.example.com", (message) => Effect.sync(() => sent.push(message)))
      yield* mailer.send(mail)
      expect(sent).toEqual([{ from: "tutor@mail.example.com", ...mail }])
      expect(mail.text).toContain("https://t.example/auth/x")
    })
  )

  it.effect("fails with the binding's error code, not the address", () =>
    Effect.gen(function* () {
      const mailer = Mailer.make("tutor@mail.example.com", () =>
        Effect.fail({ cause: codedError("E_RECIPIENT_PLAN_RESTRICTED") })
      )
      const error = yield* Effect.flip(mailer.send(mail))
      expect(error.code).toBe("E_RECIPIENT_PLAN_RESTRICTED")
      expect(JSON.stringify(error) + error.message).not.toContain("learner@example.org")
    })
  )

  it("names errors without a code", () => {
    expect(errorCode(new TypeError("no recipient"))).toBe("E_TYPE_ERROR")
    expect(errorCode("boom")).toBe("E_UNKNOWN")
    expect(errorCode(codedError("E_DAILY_LIMIT_EXCEEDED"))).toBe("E_DAILY_LIMIT_EXCEEDED")
  })

  it("counts due skills in words a person would use", () => {
    expect(reviewsDueMail("a@b.test", 1, "https://t.example").subject).toBe("One skill is due for review")
    expect(reviewsDueMail("a@b.test", 4, "https://t.example").subject).toBe("4 skills are due for review")
  })
})
