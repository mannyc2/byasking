import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { courses } from "./support/api.ts"
import { CourseId } from "@tutor/domain"
import { AppRoute } from "../src/routes.ts"
import { button, goTo, heading, link, morning, open, openApp } from "./support/app.ts"
import { separatorsIn } from "./support/records.ts"

const meno = {
  courseId: "meno",
  title: "Plato's Meno",
  description: "Whether virtue can be taught, read closely.",
  skills: 6,
  sources: 1
}

/** What the browser found, apart from the learner's own list above it. */
const found = HtmlLocator.role("list", { name: "Courses" })

describe("Courses", () => {
  it.effect("lists the learner's courses, and searches them while the catalogue isn't on the server", () => {
    const { layer } = open("/courses")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Courses")).toExist()
      yield* play.expect(heading("Your courses")).toExist()
      yield* play.expect(Locator.text("1 review due")).toExist()
      // Each of the learner's own courses opens in the studio too.
      yield* play.expect(link("Edit Logic in Studio")).toHaveAttributes({ href: "/studio/logic" })
      yield* play.expect(link("Edit Geometry in Studio")).toHaveAttributes({ href: "/studio/geometry" })
      expect(separatorsIn(play.root.text())).toEqual([])
      yield* play.expect(heading("No public courses yet")).toExist()
      yield* play.type(HtmlLocator.label("Find a course"), "geo")
      yield* play.expect(Locator.inside(found, Locator.text("Geometry"))).toExist()
      yield* play.expect(Locator.inside(found, Locator.text("Logic"))).toBeAbsent()
    }).pipe(Effect.provide(layer))
  })

  it.effect("offers a shared course from the catalogue, and starts it", () => {
    const { api, layer } = open("/courses", {
      answers: {
        "/api/catalogue": () => Response.json({ courses: [meno] }),
        "/api/catalogue/meno": () => Response.json(meno),
        "/api/catalogue/meno/copy": () => Response.json({ courseId: "meno" })
      }
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(Locator.inside(found, Locator.text("Plato's Meno"))).toExist()
      // A course the learner doesn't have offers to start it.
      yield* play
        .expect(Locator.inside(found, link("Open Plato's Meno")))
        .toHaveAttributes({ href: "/courses?start=meno" })
      yield* goTo(AppRoute.Courses({ search: { start: CourseId.make("meno") } }))
      yield* play.expect(heading("Start this course")).toExist()
      yield* play.click(button("Start course"))
      expect(api.count("/api/catalogue/meno/copy")).toBe(1)
      // It's the learner's now, so its page opens.
      yield* play.expect(heading("Couldn't find this course")).toExist()
      expect(api.requests.at(-1)?.path).toBe("/api/courses/meno")
    }).pipe(Effect.provide(layer))
  })

  it.effect("starts a course of the learner's own from what they want to learn", () => {
    const created = { courseId: "platos-meno-0000", version: 1, nextSkill: null }
    const { api, layer } = open("/courses", {
      answers: { "/api/courses": (method) => (method === "POST" ? Response.json(created) : Response.json(courses)) }
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(
        Locator.inside(HtmlLocator.role("region", { name: "Start your own" }), button("Start your own course"))
      )
      yield* play.type(HtmlLocator.label("What do you want to learn?"), "Plato's Meno")
      yield* play.click(button("Start course"))
      // Its page opens next, under an id made from the goal.
      yield* play.expect(heading("Couldn't find this course")).toExist()
      expect(api.requests.filter(({ method, path }) => method === "POST" && path === "/api/courses")).toHaveLength(1)
      expect(api.requests.at(-1)?.path).toMatch(/^\/api\/courses\/platos-meno-[0-9a-f]{4}$/)
    }).pipe(Effect.provide(layer))
  })
})
