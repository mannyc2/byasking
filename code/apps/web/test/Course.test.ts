import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { button, heading, inPage, link, morning, open, openApp } from "./support/app.ts"
import { logic } from "./support/api.ts"
import { separatorsIn } from "./support/records.ts"

const ada = { name: "Ada", skillId: "validity", learned: 0, me: true }
const bob = { name: "Bob", skillId: "truth-tables", learned: 1, me: false }
const LEARNERS = "/api/courses/logic/learners"

describe("the others learning a course", () => {
  it.effect("shows who chose to be seen and what they're on, and the reader only once they give a name", () => {
    let shownAs: string | null = null
    const { api, layer } = open("/courses/logic?tab=people", {
      answers: {
        [LEARNERS]: (method, body) => {
          if (method === "POST") shownAs = (body as { readonly name: string | null }).name
          const learners = shownAs === null ? [bob] : [{ ...ada, name: shownAs }, bob]
          return Response.json({ visibility: "link", mine: true, shownAs, learners })
        }
      }
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Who's learning this")).toExist()
      yield* play.expect(Locator.text("On Truth tables")).toExist()
      yield* play.expect(Locator.text("1 of 2 learned")).toExist()
      yield* play.click(button("Show me here"))
      // Never filled in for them: others will read it.
      yield* play.expect(HtmlLocator.label("Name to show")).toHaveValue("")
      yield* play.expect(button("Show me")).toHaveAttributes({ "aria-disabled": "true" })
      yield* play.type(HtmlLocator.label("Name to show"), "Ada L")
      yield* play.click(button("Show me"))
      yield* play.expect(Locator.text("Ada L (you)")).toExist()
      yield* play.click(button("Hide me"))
      yield* play.expect(Locator.text("Ada L (you)")).toBeAbsent()
      yield* play.expect(button("Show me here")).toExist()
      const sent = api.requests.filter(({ method, path }) => method === "POST" && path === LEARNERS)
      expect(sent.map(({ body }) => body)).toEqual([{ name: "Ada L" }, { name: null }])
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(layer))
  })

  it.effect("keeps the others apart from the learner's own skills, a tab each", () => {
    const answers = {
      [LEARNERS]: () => Response.json({ visibility: "link", mine: true, shownAs: null, learners: [bob] })
    }
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      const people = HtmlLocator.role("tab", { name: /^People/ })
      yield* play.expect(people).toHaveText("People 1")
      yield* play.expect(inPage(link("Truth tables"))).toExist()
      yield* play.expect(Locator.text("Bob")).toBeAbsent()
      yield* play.expect(button("Share")).toBeAbsent()
      yield* play.click(people)
      yield* play.expect(Locator.text("Bob")).toExist()
      yield* play.expect(button("Share")).toExist()
      yield* play.expect(inPage(link("Truth tables"))).toBeAbsent()
    }).pipe(Effect.provide(open("/courses/logic", { answers }).layer))
  })

  it.effect("offers to share a course only its owner can open, and nothing to share on a copy", () => {
    const answers = (mine: boolean) => ({
      answers: { [LEARNERS]: () => Response.json({ visibility: "private", mine, shownAs: null, learners: [] }) }
    })
    const shares = (mine: boolean, words: string) =>
      Effect.gen(function* () {
        yield* TestClock.setTime(morning)
        const play = yield* openApp
        yield* play.expect(Locator.text(words, { exact: false })).toExist()
        return play
      }).pipe(Effect.provide(open("/courses/logic?tab=people", answers(mine)).layer))
    return Effect.gen(function* () {
      const own = yield* shares(true, "Only you can open this course")
      expect(own.root.text()).toContain("Share")
      const copy = yield* shares(false, "Only its owner can open this course now")
      expect(copy.root.text()).not.toContain("Share")
    })
  })
})

describe("Course", () => {
  it.effect("shows the course's skills, each linked to its page, with the way into a session", () => {
    const { layer } = open("/courses/logic")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Logic")).toExist()
      yield* play.expect(link("Edit")).toHaveAttributes({ href: "/studio/logic" })
      yield* play.expect(inPage(link("Courses"))).toHaveAttributes({ href: "/courses" })
      yield* play.expect(Locator.text("Up next")).toExist()
      yield* play.expect(link("Truth tables")).toHaveAttributes({ href: "/courses/logic/skills/truth-tables" })
      // The tutor teaches Validity next, so it's open though what it needs isn't used unaided yet.
      yield* play.expect(link("Validity")).toHaveAttributes({ href: "/courses/logic/skills/validity" })
      expect(separatorsIn(play.root.text())).toEqual([])

      yield* play.click(button("Start a session"))
      yield* play.expect(HtmlLocator.role("img", { name: /level 2 of 5/ })).toExist()
    }).pipe(Effect.provide(layer))
  })

  it.effect("draws the map as a list on request, and always on a phone", () => {
    const { layer } = open("/courses/logic")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      const list = HtmlLocator.role("radio", { name: "List" })
      yield* play.expect(HtmlLocator.role("radio", { name: "Map" })).toHaveAttributes({ "aria-checked": "true" })
      yield* play.click(list)
      yield* play.expect(list).toHaveAttributes({ "aria-checked": "true" })
      yield* play.expect(link("Truth tables")).toHaveAttributes({ href: "/courses/logic/skills/truth-tables" })
    }).pipe(Effect.provide(layer))
  })

  it.effect("picks out the skills in one state from the map's key, and shows them all again", () => {
    const [tables, validity] = logic.skills
    const further = {
      ...logic,
      skills: [
        { ...tables, level: 5 },
        { ...validity, level: 1 }
      ]
    }
    const { layer } = open("/courses/logic", { answers: { "/api/courses/logic": () => Response.json(further) } })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      const key = (name: RegExp) => HtmlLocator.role("button", { name })
      yield* play.click(HtmlLocator.role("radio", { name: "List" }))
      yield* play.expect(key(/1 learning/)).toHaveAttributes({ "aria-pressed": "false" })
      yield* play.click(key(/1 learning/))
      yield* play.expect(key(/1 learning/)).toHaveAttributes({ "aria-pressed": "true" })
      const rows = HtmlLocator.role("list", { name: "Skills in Logic" })
      const row = (name: string) => Locator.inside(rows, Locator.text(name, { exact: true }))
      yield* play.expect(row("Validity")).toExist()
      yield* play.expect(row("Truth tables")).toBeAbsent()
      yield* play.click(key(/1 learning/))
      yield* play.expect(row("Truth tables")).toExist()
    }).pipe(Effect.provide(layer))
  })

  it.effect("says when the course has no skills yet", () => {
    const empty = { courseId: "logic", title: "Logic", version: 1, skills: [], nextSkill: null, activeAgent: null }
    const { layer } = open("/courses/logic", { answers: { "/api/courses/logic": () => Response.json(empty) } })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("No skills yet")).toExist()
    }).pipe(Effect.provide(layer))
  })
})
