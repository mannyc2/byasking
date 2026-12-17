import { describe, expect, it } from "vitest"
import { MAGIC_LINK_SUBJECT, type MailSender, errorCode, sendMagicLinkEmail } from "../src/mail.ts"

const fakeSender = (fail?: unknown) => {
  const sent: Array<Parameters<MailSender["send"]>[0]> = []
  const sender: MailSender = {
    send: async (message) => {
      if (fail !== undefined) throw fail
      sent.push(message)
      return { messageId: `m${sent.length}` }
    }
  }
  return { sender, sent }
}

const codedError = (code: string) => Object.assign(new Error("send failed"), { code })

describe("magic-link mail through the send_email binding", () => {
  it("sends one plain-text message from the sender to the learner with the link", async () => {
    const { sender, sent } = fakeSender()
    const failures: unknown[] = []
    await sendMagicLinkEmail(sender, "tutor@mail.example.com", "learner@example.org", "https://t.example/auth/x", (d) =>
      failures.push(d))
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ from: "tutor@mail.example.com", to: "learner@example.org", subject: MAGIC_LINK_SUBJECT })
    expect(sent[0]!.text).toContain("https://t.example/auth/x")
    expect(failures).toEqual([])
  })

  it("reports the binding's error code, not the address, and throws", async () => {
    const { sender } = fakeSender(codedError("E_RECIPIENT_PLAN_RESTRICTED"))
    const failures: unknown[] = []
    await expect(
      sendMagicLinkEmail(sender, "tutor@mail.example.com", "learner@example.org", "https://t.example/auth/x", (d) =>
        failures.push(d))
    ).rejects.toThrow("E_RECIPIENT_PLAN_RESTRICTED")
    expect(failures).toEqual([{ code: "E_RECIPIENT_PLAN_RESTRICTED" }])
    expect(JSON.stringify(failures)).not.toContain("learner@example.org")
  })

  it("names errors without a code", () => {
    expect(errorCode(new TypeError("no recipient"))).toBe("E_TYPE_ERROR")
    expect(errorCode("boom")).toBe("E_UNKNOWN")
    expect(errorCode(codedError("E_DAILY_LIMIT_EXCEEDED"))).toBe("E_DAILY_LIMIT_EXCEEDED")
  })
})
