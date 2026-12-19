import { describe, expect, it } from "@effect/vitest"
import { Level } from "@tutor/domain"
import { DateTime } from "effect"
import { confirmDialog, dueOf, errorWords, levelMeter, missingWords, retryButton } from "../src/logic.ts"

describe("Due", () => {
  // Half past one in the morning in Athens, which is still the day before in UTC.
  const now = DateTime.makeZonedUnsafe("2026-12-18T23:30:00Z", { timeZone: "Europe/Athens" })
  const said = (parts: Partial<DateTime.DateTime.PartsForMath>) => {
    const due = dueOf({ at: DateTime.add(now, parts), now })
    return due._tag === "Later" ? "Later" : due.words
  }

  it("goes by the learner's own day", () => {
    expect([said({ hours: -1 }), said({ hours: -2 }), said({ hours: 20 }), said({ hours: 23 })]).toEqual([
      "Due now",
      "Overdue",
      "Due today",
      "Later"
    ])
    expect(dueOf({ at: null, now })).toMatchObject({ words: "No review planned" })
  })
})

describe("levels", () => {
  it("fill five steps, and say what the level means", () => {
    expect(levelMeter({ skill: "Recollection", level: Level.make(3), size: "full" })).toMatchObject({
      label: "Recollection",
      max: 5,
      value: 3,
      words: "Level 3: uses it unaided"
    })
  })

  it("count only what's still missing", () => {
    const words = (...met: ReadonlyArray<boolean>) =>
      missingWords({ to: Level.make(4), requirements: met.map((done, i) => ({ words: `${i}`, met: done })) })
    expect([words(true, true), words(true, false), words(false, false)]).toEqual([
      "Everything for level 4 is there.",
      "One thing is missing for level 4.",
      "2 things are missing for level 4."
    ])
  })
})

describe("when something goes wrong", () => {
  it("offers Try again only where it could help", () => {
    const retry = (cause: "offline" | "missing") => retryButton({ cause, what: "this course", onRetry: "again" })
    expect(retry("offline")).toMatchObject({ label: "Try again", onPress: "again" })
    expect(retry("missing")).toBeUndefined()
    expect(errorWords({ cause: "missing", what: "this course" }).title).toBe("Couldn't find this course")
  })

  it("can't confirm a loss twice, or walk away halfway", () => {
    const { cancel, confirm } = confirmDialog({
      key: "k",
      open: true,
      title: "Delete it?",
      recovery: "You can't undo this.",
      confirm: "Delete it",
      working: "Deleting",
      onConfirm: "delete",
      onClose: "close"
    })
    expect([cancel.disabled, confirm.disabled, confirm.label]).toEqual([true, true, "Deleting"])
  })
})
