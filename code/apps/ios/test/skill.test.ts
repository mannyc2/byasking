import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { Router } from "effect/ui"
import { Locator } from "effect/ui/testing"
import { CourseId, SkillId } from "@tutor/domain"
import { IosRoute } from "../src/routes.ts"
import { button, goTo, named, openApp, role } from "./support/phone.ts"
import {
  adasPhone,
  atMorning,
  CHECK_RIGHT,
  CHECK_WRONG,
  felt,
  gradeBook,
  notEarned,
  press,
  refreshControl,
  refused,
  separatorsIn,
  text,
  topOf,
  truthTablesHistory
} from "./support/records.ts"

const truthTables = IosRoute.Skill({
  params: { courseId: CourseId.make("logic"), skillId: SkillId.make("truth-tables") }
})
/** The grades, right to wrong, in the system's own segments. */
const grades = named("What should the grade be?")

describe("SkillScreen", () => {
  it.effect("shows the level, how well it's remembered, what tripped the learner up, and the checks", () => {
    const { layer } = adasPhone()
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(truthTables)
      yield* play.expect(Locator.text("Truth tables")).toExist()
      yield* play.expect(text("Level 2: explains it with help.")).toExist()
      yield* play.expect(button("Logic")).toExist()
      yield* play.expect(role("list", "The levels of Truth tables")).toExist()
      yield* play.expect(text("You'll very likely recall this today.")).toExist()
      yield* play.expect(Locator.text("Reads or as exclusive")).toExist()
      yield* play.expect(Locator.text("A review question at level 2")).toExist()
      yield* play.expect(Locator.text("A practice question at level 2")).toExist()
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("asks for the next level in a session of its own, and lists what's missing when it isn't earned", () => {
    const { api, layer } = adasPhone({ "/api/levels": () => Response.json(notEarned, { status: 409 }) })
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(truthTables)
      yield* press(button("I know this, raise it"))(play)
      yield* play.expect(text("A correct check on a different day")).toExist()
      expect(api.count("/api/sessions/start")).toBe(1)
      expect(api.count("/api/levels")).toBe(1)
      // The session is closed again whatever the answer.
      expect(api.count("/api/sessions/end")).toBe(1)
      expect(yield* felt).toContain("warning")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("raises the level when the evidence is there", () => {
    const raised = { level: 3, dueAt: null, nextSkill: null }
    const { layer } = adasPhone({ "/api/levels": () => Response.json(raised) })
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(truthTables)
      yield* press(button("I know this, raise it"))(play)
      yield* play.expect(text("Level 3")).toExist()
      expect(yield* felt).toContain("success")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("takes a grade out after asking, and strikes it at once", () => {
    // The server keeps the removal, so the read after it says so too.
    const removed = new Set<string>()
    const { api, layer } = adasPhone({
      "/api/checks/void": () => {
        removed.add(CHECK_WRONG)
        return Response.json({ skillId: "truth-tables", level: 2, dueAt: null, misconceptions: [] })
      },
      "/api/skills/history": () =>
        Response.json({
          ...truthTablesHistory,
          checks: truthTablesHistory.checks.map((check) => ({ ...check, voided: removed.has(check.checkId) }))
        })
    })
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(truthTables)
      yield* press(button('Actions for the check "A practice question at level 2"'))(play)
      yield* press(button("Remove this grade"))(play)
      yield* play.expect(text("Remove this grade?")).toExist()
      yield* press(button("Remove the grade"))(play)
      yield* play.expect(text("Removed, so it doesn't count towards the level")).toExist()
      expect(api.count("/api/checks/void")).toBe(1)
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("says a pasted token can't change a grade, and how to sign in with one that can", () => {
    const missing = () => Response.json({ _tag: "ScopeMissing", needed: "tutor:manage" }, { status: 403 })
    const { layer } = adasPhone({ [`/api/checks/${CHECK_RIGHT}/correct`]: missing })
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(truthTables)
      yield* press(button('Actions for the check "A review question at level 2"'))(play)
      yield* press(button("Change this grade"))(play)
      yield* play.fire(grades, "change", { index: 2 })
      yield* press(button("Save the change"))(play)
      yield* play.expect(text("Grades can't be changed with this phone's token. Sign out in Settings")).toExist()
      expect(yield* felt).toContain("error")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("changes a grade to the learner's, and puts the agent's back on Undo", () => {
    const { answers, checks } = gradeBook()
    const { layer } = adasPhone(answers)
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(truthTables)
      yield* press(button('Actions for the check "A review question at level 2"'))(play)
      yield* press(button("Change this grade"))(play)
      yield* play.fire(grades, "change", { index: 1 })
      yield* press(button("Save the change"))(play)
      yield* play.expect(button("Undo")).toExist()
      // One check, with both grades, though the server has it twice by now.
      yield* play.expect(button('Actions for the check "A review question at level 2"')).toExist()
      yield* play.expect(text("said correct")).toExist()
      yield* press(button("Undo"))(play)
      yield* play.expect(text("said correct")).toBeAbsent()
      yield* play.expect(button('Actions for the check "A review question at level 2"')).toExist()
      yield* play.expect(text("Removed")).toBeAbsent()
      const graded = checks.filter(({ kind }) => kind === "review").map(({ outcome, voided }) => [outcome, voided])
      expect(graded).toEqual([
        ["correct", false],
        ["partial", true],
        ["correct", true]
      ])
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("goes back to the screen under it, or to its course when a link opened it", () => {
    const { layer } = adasPhone()
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(truthTables)
      yield* press(button("Logic"))(play)
      expect(topOf(play)?._tag).toBe("Today")
      yield* Effect.flatMap(Router.Router, (router) => router.replace(truthTables))
      yield* play.expect(button("Logic")).toExist()
      yield* press(button("Logic"))(play)
      expect(topOf(play)?._tag).toBe("Course")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("reads the skill again on a pull", () => {
    const { api, layer } = adasPhone()
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(truthTables)
      yield* play.expect(Locator.text("Truth tables")).toExist()
      const before = api.count("/api/skills/history")
      yield* play.fire(refreshControl, "refresh")
      yield* play.expect(Locator.text("Truth tables")).toExist()
      expect(api.count("/api/skills/history")).toBeGreaterThan(before)
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("says when the skill isn't there", () => {
    const { layer } = adasPhone({ "/api/skills/history": () => refused(404) })
    return Effect.gen(function* () {
      yield* atMorning
      const play = yield* openApp
      yield* goTo(truthTables)
      yield* play.expect(text("Couldn't find this skill")).toExist()
    }).pipe(Effect.scoped, Effect.provide(layer))
  })
})
