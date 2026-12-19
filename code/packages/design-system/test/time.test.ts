import { describe, expect, it } from "@effect/vitest"
import { DateTime } from "effect"
import { exactTime, type TimeForm, timeWords } from "../src/options/index.ts"

/** Saturday, twenty past midday in Athens. */
const now = DateTime.makeZonedUnsafe("2026-12-19T10:20:00Z", { timeZone: "Europe/Athens" })

const words = (at: string, form: TimeForm, from = now) => timeWords({ at: DateTime.makeUnsafe(at), now: from, form })

describe("times in words", () => {
  it.each([
    ["2026-12-19T10:20:20Z", "now"],
    ["2026-12-19T10:21:00Z", "in 1 minute"],
    ["2026-12-19T09:40:00Z", "40 minutes ago"],
    ["2026-12-19T13:20:00Z", "in 3 hours"],
    ["2026-12-20T10:20:00Z", "tomorrow"],
    ["2026-12-18T08:00:00Z", "yesterday"],
    ["2026-12-22T10:20:00Z", "in 3 days"],
    ["2027-01-09T10:20:00Z", "in 3 weeks"],
    ["2027-03-19T10:20:00Z", "in 3 months"],
    ["2024-12-19T10:20:00Z", "2 years ago"]
  ])("%s is %s", (at, expected) => {
    expect(words(at, "relative")).toBe(expected)
  })

  it("names a day only when the name can mean one day", () => {
    expect(words("2026-12-25T10:00:00Z", "day")).toBe("Friday")
    expect(words("2026-12-26T10:00:00Z", "day")).toBe("26 December")
    expect(words("2026-12-17T10:00:00Z", "day")).toBe("17 December")
  })

  it("counts days in the learner's zone", () => {
    // 22:30 in London is already tomorrow in Athens.
    expect(words("2026-12-19T22:30:00Z", "day")).toBe("Tomorrow")
    expect(words("2026-12-19T22:30:00Z", "day", DateTime.setZoneNamedUnsafe(now, "Europe/London"))).toBe("Today")
    expect(words("2026-12-19T22:30:00Z", "clock")).toBe("00:30")
  })

  it("counts a short day as a whole one", () => {
    // Clocks go forward in Athens on 28 March 2027, so that day has 23 hours.
    const before = DateTime.makeZonedUnsafe("2027-03-27T20:00:00Z", { timeZone: "Europe/Athens" })
    expect(words("2027-03-29T05:00:00Z", "relative", before)).toBe("in 2 days")
  })

  it("gives the year only when it isn't this one, and always in full", () => {
    expect(words("2026-12-30T12:00:00Z", "date")).toBe("30 December")
    expect(words("2027-01-30T12:00:00Z", "date")).toBe("30 January 2027")
    expect(exactTime({ at: DateTime.makeUnsafe("2026-12-22T12:05:00Z"), now })).toBe(
      "Tuesday 22 December 2026 at 14:05"
    )
  })
})
