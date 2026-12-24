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
  version: 1,
  skills: 6,
  sources: 1
}

/** The course's own page in the catalogue, with its whole map. */
const menoDetails = {
  course: {
    ...meno,
    visibility: "public",
    skills: ["virtue", "recollection"].map((id) => ({ id, name: id, prerequisites: [] })),
    publishedAt: "2026-12-01T09:00:00.000Z",
    mine: false
  },
  sources: [],
  versions: []
}

/** What the browser found, apart from the learner's own list above it. */
const found = HtmlLocator.role("list", { name: "Courses" })
const mine = (name: string) => Locator.inside(HtmlLocator.role("list", { name: "Your courses" }), link(name))

describe("Courses", () => {
  it.effect("lists the learner's courses, and searches them and the catalogue together", () => {
    const { api, layer } = open("/courses")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Courses")).toExist()
      yield* play.expect(heading("Your courses")).toExist()
      yield* play.expect(mine("Resume Logic: Validity")).toHaveAttributes({ href: "/sessions/logic" })
      expect(separatorsIn(play.root.text())).toEqual([])
      yield* play.type(HtmlLocator.label("Find a course"), "geo")
      expect(api.requests.at(-1)).toMatchObject({ path: "/api/catalogue", query: "?query=geo" })
      // The search is of both: the learner's own that match stay, and nothing says that no shared one did.
      yield* play.expect(mine("Geometry")).toExist()
      yield* play.expect(mine("Logic")).toBeAbsent()
      yield* play.expect(heading("Courses to start")).toBeAbsent()
      yield* play.type(HtmlLocator.label("Find a course"), "geology")
      yield* play.expect(heading("No public courses match geology")).toExist()
    }).pipe(Effect.provide(layer))
  })

  it.effect("offers a shared course from the catalogue, and starts it", () => {
    const { api, layer } = open("/courses", {
      answers: {
        "/api/catalogue": () => Response.json({ courses: [meno], nextAfter: null }),
        "/api/catalogue/meno": () => Response.json(menoDetails),
        "/api/catalogue/meno/copy": () => Response.json({ courseId: "meno", title: meno.title, skills: 2, version: 1 })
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
      // It has the page to itself.
      yield* play.expect(heading("Your courses")).toBeAbsent()
      yield* play.click(button("Start course"))
      expect(api.count("/api/catalogue/meno/copy")).toBe(1)
      // It's the learner's now, so its page opens.
      yield* play.expect(heading("Couldn't find this course")).toExist()
      expect(api.count("/api/courses/meno")).toBe(1)
    }).pipe(Effect.provide(layer))
  })

  it.effect("lists a course once, under the learner's own, however they came by it", () => {
    const { layer } = open("/courses", {
      answers: {
        "/api/catalogue": () =>
          Response.json({
            courses: [
              meno,
              // Started from the catalogue, so it has the same id.
              { ...meno, courseId: "geometry", title: "Geometry" },
              // Published by the learner, so its id has a hash after theirs.
              { ...meno, courseId: "logic-0123456789ab", title: "Logic" },
              // Someone else's, whose id happens to start the same.
              { ...meno, courseId: "logic-ba9876543210", title: "Logic for lawyers" }
            ],
            nextAfter: null
          })
      }
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(Locator.inside(found, link("Open Plato's Meno"))).toExist()
      yield* play.expect(Locator.inside(found, link("Open Logic for lawyers"))).toExist()
      yield* play.expect(Locator.inside(found, HtmlLocator.role("link"))).toHaveCount(2)
    }).pipe(Effect.provide(layer))
  })

  it.effect("starts a course of the learner's own on a page that asks only what they want to learn", () => {
    const created = { courseId: "platos-meno-0000", version: 1, nextSkill: null }
    const { api, layer } = open("/courses", {
      answers: { "/api/courses": (method) => (method === "POST" ? Response.json(created) : Response.json(courses)) }
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(link("New course")).toHaveAttributes({ href: "/new" })
      yield* goTo(AppRoute.NewCourse())
      yield* play.expect(heading("What do you want to learn?")).toExist()
      yield* play.type(HtmlLocator.label("What do you want to learn?"), "Plato's Meno")
      yield* play.click(button("Start course"))
      // Its page opens next, under an id made from the goal.
      yield* play.expect(heading("Couldn't find this course")).toExist()
      expect(api.requests.filter(({ method, path }) => method === "POST" && path === "/api/courses")).toHaveLength(1)
      expect(api.requests.some(({ path }) => /^\/api\/courses\/platos-meno-[0-9a-f]{4}$/.test(path))).toBe(true)
    }).pipe(Effect.provide(layer))
  })
})
