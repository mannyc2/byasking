import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { refused } from "./support/api.ts"
import { button, dialog, heading, link, morning, open, openApp } from "./support/app.ts"
import {
  CHECK_RIGHT,
  CHECK_WRONG,
  logicReviewed,
  notEarned,
  separatorsIn,
  sessionEnded,
  sessionStarted,
  truthTablesHistory
} from "./support/records.ts"

const visit = (answers: Record<string, () => Response> = {}) =>
  open("/courses/logic/skills/truth-tables", {
    answers: {
      "/api/courses/logic": () => Response.json(logicReviewed),
      "/api/skills/history": () => Response.json(truthTablesHistory),
      "/api/sessions/start": () => Response.json(sessionStarted),
      "/api/sessions/end": () => Response.json(sessionEnded),
      ...answers
    }
  })

/** Where the server records the check once its grade is changed. */
const CHECK_AGAIN = "00000000-0000-4000-8000-000000000199"

const tab = (name: string) => HtmlLocator.role("tab", { name })

describe("Skill", () => {
  it.effect("opens on the level and how well it's remembered, with the checks and what trips it up a tab away", () => {
    const { layer } = visit()
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Truth tables")).toExist()
      yield* play.expect(link("Logic")).toHaveAttributes({ href: "/courses/logic" })
      yield* play.expect(tab("Overview")).toHaveAttributes({ "aria-selected": "true" })
      yield* play.expect(heading("Level")).toExist()
      yield* play.expect(heading("Remembering it")).toExist()
      yield* play.expect(Locator.text("You'll very likely recall this today.", { exact: false })).toExist()
      // The other two tabs' content waits for its tab.
      yield* play.expect(Locator.text("Reads or as exclusive")).toBeAbsent()
      yield* play.expect(Locator.text("A review question at level 2")).toBeAbsent()
      expect(separatorsIn(play.root.text())).toEqual([])

      yield* play.click(tab("Checks"))
      yield* play.expect(tab("Checks")).toHaveAttributes({ "aria-selected": "true" })
      yield* play.expect(Locator.text("A review question at level 2")).toExist()
      yield* play.expect(Locator.text("A practice question at level 2")).toExist()
      yield* play.expect(heading("Level")).toBeAbsent()
      expect(separatorsIn(play.root.text())).toEqual([])

      yield* play.click(tab("Misconceptions"))
      yield* play.expect(Locator.text("Reads or as exclusive")).toExist()
      yield* play.expect(Locator.text("A review question at level 2")).toBeAbsent()
      expect(separatorsIn(play.root.text())).toEqual([])

      yield* play.click(tab("Overview"))
      yield* play.expect(heading("Level")).toExist()
      expect(play.root.head().title).toBe("Truth tables in Socratic tutor")
    }).pipe(Effect.provide(layer))
  })

  it.effect("asks for the next level in a session of its own, and lists what's missing when it isn't earned", () => {
    const { api, layer } = visit({ "/api/levels": () => Response.json(notEarned, { status: 409 }) })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(button("I know this, raise it"))
      yield* play.expect(Locator.text("A correct check on a different day", { exact: false })).toExist()
      expect(api.count("/api/sessions/start")).toBe(1)
      expect(api.count("/api/levels")).toBe(1)
      // The session is closed again whatever the answer.
      expect(api.count("/api/sessions/end")).toBe(1)
    }).pipe(Effect.provide(layer))
  })

  it.effect("takes a grade out after asking, and strikes it at once", () => {
    const standing = { skillId: "truth-tables", level: 2, dueAt: null, misconceptions: [] }
    // The server keeps the removal, so the read after it says so too.
    const removed = new Set<string>()
    const { api, layer } = visit({
      "/api/checks/void": () => (removed.add(CHECK_WRONG), Response.json(standing)),
      "/api/skills/history": () =>
        Response.json({
          ...truthTablesHistory,
          checks: truthTablesHistory.checks.map((check) => ({ ...check, voided: removed.has(check.checkId) }))
        })
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(tab("Checks"))
      yield* play.click(button('Actions for the check "A practice question at level 2"'))
      yield* play.click(HtmlLocator.role("menuitem", { name: "Remove this grade" }))
      yield* play.expect(dialog("Remove this grade?")).toExist()
      yield* play.click(button("Remove the grade"))
      yield* play.expect(Locator.text("Removed")).toExist()
      expect(api.count("/api/checks/void")).toBe(1)
    }).pipe(Effect.provide(layer))
  })

  it.effect("changes a grade, says when that didn't go through, and puts the agent's back on Undo", () => {
    let down = true
    const standing = { skillId: "truth-tables", level: 2, dueAt: null, misconceptions: [] }
    // The server records the corrected check under a new id, and a later change has to name that one.
    const { api, layer } = visit({
      [`/api/checks/${CHECK_RIGHT}/correct`]: () =>
        down ? refused(503) : Response.json({ ...standing, checkId: CHECK_AGAIN, from: "correct", to: "wrong" }),
      [`/api/checks/${CHECK_AGAIN}/correct`]: () =>
        Response.json({ ...standing, checkId: CHECK_AGAIN, from: "wrong", to: "correct" })
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(tab("Checks"))
      yield* play.click(button('Actions for the check "A review question at level 2"'))
      yield* play.click(HtmlLocator.role("menuitem", { name: "Change this grade" }))
      // Each grade's name carries what it means: "Wrong. What you said wasn't right."
      yield* play.click(HtmlLocator.role("radio", { name: /^Wrong/ }))
      yield* play.click(button("Save the change"))
      yield* play.expect(Locator.text("The grade couldn't be changed. Try again.")).toExist()
      down = false
      yield* play.click(button("Save the change"))
      expect(api.requests.findLast(({ method }) => method === "POST")?.body).toEqual({
        eventId: expect.any(String),
        outcome: "wrong"
      })
      yield* play.expect(Locator.text("The grade couldn't be changed. Try again.")).toBeAbsent()
      yield* play.click(button("Undo"))
      yield* play.expect(button("Undo")).toBeAbsent()
      expect(api.requests.findLast(({ method }) => method === "POST")).toMatchObject({
        path: `/api/checks/${CHECK_AGAIN}/correct`,
        body: { outcome: "correct", reason: "Undone by the learner" }
      })
    }).pipe(Effect.provide(layer))
  })

  it.effect("says when the skill isn't there", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Couldn't find this skill")).toExist()
    }).pipe(Effect.provide(visit({ "/api/skills/history": () => refused(404) }).layer))
  )
})
