import { describe, expect, it } from "@effect/vitest"
import { SkillMapView } from "@tutor/core/capabilities/skillMap"
import { CourseId, CourseVersion, SkillId, type SkillSeed } from "@tutor/domain"
import { DateTime, Effect, Layer } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Story, TestHost } from "effect/ui/testing"
import { afterEach, vi } from "vitest"
import { StudioPage } from "../src/pages/Studio.ts"
import {
  addSkill,
  applySteps,
  dropSent,
  moveSkill,
  type Outcome,
  slugFor,
  splitSkill,
  type Step,
  toggleNeed
} from "../src/studio/dagEditor.logic.ts"
import { DagMessage, DagNotice } from "../src/studio/dagEditor.model.ts"
import { StudioDagEditorNoDeps } from "../src/studio/dagEditor.web.ts"
import { SaveOutcome, SaveSkillMap } from "../src/studio/writes.ts"
import { separatorsIn } from "./support/records.ts"

const id = (skill: string) => SkillId.make(skill)
const seed = (skill: string, name: string, prerequisites: ReadonlyArray<string> = []): SkillSeed => ({
  id: id(skill),
  name,
  prerequisites: prerequisites.map(id)
})

/** Counting, then adding, then adding in columns: each needs the one before. */
const sums = [seed("count", "Counting"), seed("add", "Adding", ["count"]), seed("columns", "Columns", ["add"])]
const map = { courseId: CourseId.make("sums"), version: CourseVersion.make(3), skills: sums }

const stepOf = (outcome: Outcome): Step => {
  if (outcome._tag === "Refused") throw new Error(outcome.reason)
  return outcome.step
}

describe("the skill map's rules", () => {
  it("refuses a prerequisite that would go round in a loop, and says the way round in words", () => {
    const outcome = toggleNeed(sums, id("count"), id("columns"))
    expect(outcome).toEqual({
      _tag: "Refused",
      reason:
        '"Counting" can\'t need "Columns". "Columns" already needs "Adding", which needs "Counting", so that would go round in a loop.'
    })
    expect(toggleNeed(sums, id("add"), id("add"))).toEqual({ _tag: "Refused", reason: "A skill can't need itself." })
  })

  it("names a new skill's id from its name, unlike any id taken", () => {
    expect(slugFor("Truth tables!", new Set())).toBe("truth-tables")
    expect(slugFor("Truth tables", new Set(["truth-tables"]))).toBe("truth-tables-2")
    expect(slugFor("∑∑", new Set())).toBe("skill")
    const added = stepOf(addSkill(sums, "  Carrying "))
    expect(added.edits).toEqual([
      { _tag: "AddSkill", skillId: "carrying", name: "Carrying", prerequisites: [], after: null }
    ])
    expect(addSkill(sums, "   ")._tag).toBe("Refused")
  })

  it("splits a skill: the first part keeps its needs, the second needs the first, and dependents need the second", () => {
    const split = stepOf(splitSkill(sums, id("add"), "Adding units", "Adding tens"))
    expect(split.edits.map((edit) => edit._tag)).toEqual(["SplitSkill", "UpdatePrerequisites", "UpdatePrerequisites"])
    expect(applySteps(sums, [split])).toEqual([
      seed("count", "Counting"),
      seed("adding-units", "Adding units", ["count"]),
      seed("adding-tens", "Adding tens", ["adding-units"]),
      seed("columns", "Columns", ["adding-tens"])
    ])
    expect(splitSkill(sums, id("add"), "Same", "Same")._tag).toBe("Refused")
  })

  it("never moves a skill before what it needs", () => {
    expect(moveSkill(sums, id("add"), -1)).toEqual({
      _tag: "Refused",
      reason: '"Adding" needs "Counting", so it can\'t come before it.'
    })
    const free = [...sums, seed("tally", "Tally")]
    const moved = stepOf(moveSkill(free, id("tally"), -1))
    expect(applySteps(free, [moved]).map((s) => s.id)).toEqual(["count", "add", "tally", "columns"])
  })

  it("keeps what wasn't sent of a step half sent", () => {
    const split = stepOf(splitSkill(sums, id("add"), "Adding units", "Adding tens"))
    const added = stepOf(addSkill(sums, "Carrying"))
    expect(dropSent([split, added], 2)).toEqual([{ ...split, edits: split.edits.slice(2) }, added])
    expect(dropSent([split, added], 4)).toEqual([])
  })
})

describe("the skill map editor", () => {
  it.effect("refuses a loop before anything is sent", () =>
    Effect.gen(function* () {
      const s = yield* Story.make(StudioDagEditorNoDeps, { map })
      s.send(DagMessage.PressedSkill({ skillId: id("count") }))
      s.send(DagMessage.ToggledNeed({ prerequisite: id("columns") })).expectNone()
      expect(s.model.steps).toEqual([])
      expect(s.model.notice?._tag).toBe("Refused")
      s.send(DagMessage.PressedSave()).expectNone()
    })
  )

  it.effect("adds and splits skills, takes them back one at a time, and resets", () =>
    Effect.gen(function* () {
      const s = yield* Story.make(StudioDagEditorNoDeps, { map })
      s.send(DagMessage.TypedNewName({ value: "Carrying" })).send(DagMessage.PressedAdd())
      expect(s.model.newName).toBe("")
      s.send(DagMessage.PressedSkill({ skillId: id("add") }))
      s.send(DagMessage.TypedFirstPart({ value: "Adding units" }))
      s.send(DagMessage.TypedSecondPart({ value: "Adding tens" }))
      s.send(DagMessage.PressedSplit())
      expect(applySteps(sums, s.model.steps).map((skill) => skill.id)).toEqual([
        "count",
        "adding-units",
        "adding-tens",
        "columns",
        "carrying"
      ])
      s.send(DagMessage.PressedUndo())
      expect(applySteps(sums, s.model.steps).map((skill) => skill.id)).toEqual(["count", "add", "columns", "carrying"])
      s.send(DagMessage.PressedReset())
      expect(s.model.steps).toEqual([])
    })
  )

  it.effect("saves every change in order, against the version it read", () =>
    Effect.gen(function* () {
      const s = yield* Story.make(StudioDagEditorNoDeps, { map })
      s.send(DagMessage.TypedNewName({ value: "Carrying" })).send(DagMessage.PressedAdd())
      s.send(DagMessage.PressedSave()).expectExact(SaveSkillMap)
      expect(s.pending[0]?.command.args).toMatchObject({
        courseId: "sums",
        version: 3,
        edits: [{ _tag: "AddSkill", skillId: "carrying" }]
      })
      expect(s.model.saving).toBe(true)
      const view = SkillMapView.make({
        ...map,
        version: CourseVersion.make(4),
        skills: [...sums, seed("carrying", "Carrying")]
      })
      s.resolve(SaveSkillMap, SaveOutcome.cases.Saved.make({ view }))
      expect(s.model.steps).toEqual([])
      expect(s.model.saved?.version).toBe(4)
      expect(s.model.notice).toEqual(DagNotice.Saved({ count: 1 }))
    })
  )

  it.effect("keeps the changes unsent when someone else changed the map", () =>
    Effect.gen(function* () {
      const s = yield* Story.make(StudioDagEditorNoDeps, { map })
      s.send(DagMessage.TypedNewName({ value: "Carrying" })).send(DagMessage.PressedAdd())
      s.send(DagMessage.PressedSave()).expectExact(SaveSkillMap)
      s.resolve(SaveSkillMap, SaveOutcome.cases.Stopped.make({ sent: 0, view: null, status: 409 }))
      expect(s.model.notice).toEqual(DagNotice.Conflict())
      expect(s.model.steps).toHaveLength(1)
      expect(s.model.saving).toBe(false)
    })
  )
})

/** The API as the studio sees it, with every request's body kept to look at. */
const server = (answer: (path: string, method: string, body: unknown) => Response) => {
  vi.stubGlobal("location", new URL("https://tutor.test/"))
  const sent: Array<{ readonly path: string; readonly method: string; readonly body: unknown }> = []
  const layer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.sync(() => {
        const body = request.body._tag === "Uint8Array" ? JSON.parse(new TextDecoder().decode(request.body.body)) : null
        sent.push({ path: url.pathname, method: request.method, body })
        return HttpClientResponse.fromWeb(request, answer(url.pathname, request.method, body))
      })
    )
  )
  const page = Layer.mergeAll(layer, DateTime.layerCurrentZoneNamed("Europe/Athens")).pipe(
    Layer.provideMerge(TestHost.layer())
  )
  return { page, sent, posts: () => sent.filter(({ method }) => method === "POST") }
}

const course = {
  courseId: "sums",
  title: "Sums",
  version: 3,
  skills: sums.map(({ id: skillId, name, prerequisites }) => ({
    skillId,
    name,
    prerequisites,
    level: 0,
    dueAt: null,
    misconceptions: []
  })),
  nextSkill: null,
  activeAgent: null
}

const button = (name: string | RegExp) => HtmlLocator.role("button", { name })

describe("the skill map on the studio page", () => {
  afterEach(() => void vi.unstubAllGlobals())

  it.effect("refuses a loop with nothing sent, then saves a new skill against the course's version", () => {
    const api = server((path, method, body) => {
      if (path === "/api/courses/sums" && method === "GET") return Response.json(course)
      if (path === "/api/courses/sums/skills") {
        return Response.json({ courseId: "sums", version: 4, skills: [...sums, seed("carrying", "Carrying")] })
      }
      return Response.json({ body }, { status: 404 })
    })
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(StudioPage, { courseId: CourseId.make("sums") })
      yield* play.expect(HtmlLocator.role("heading", { name: "Sums" })).toExist()
      yield* play.click(button("Counting"))
      yield* play.click(HtmlLocator.role("checkbox", { name: /^Columns/ }))
      yield* play.expect(Locator.text("so that would go round in a loop.")).toExist()
      expect(api.posts()).toEqual([])
      yield* play.type(HtmlLocator.label("New skill"), "Carrying")
      yield* play.click(button("Add skill"))
      yield* play.expect(Locator.text("One change not saved yet.")).toExist()
      expect(separatorsIn(play.root.text())).toEqual([])
      yield* play.click(button("Save"))
      expect(api.posts()).toEqual([
        {
          path: "/api/courses/sums/skills",
          method: "POST",
          body: {
            eventId: expect.any(String),
            courseId: "sums",
            expectedVersion: 3,
            edit: { _tag: "AddSkill", skillId: "carrying", name: "Carrying", prerequisites: [], after: null }
          }
        }
      ])
      yield* play.expect(Locator.text("One change saved.")).toExist()
    }).pipe(Effect.provide(api.page))
  })

  it.effect(
    "says the map moved on when the server answers 409, and keeps the change until the map is read again",
    () => {
      const api = server((path, method) =>
        path === "/api/courses/sums" && method === "GET"
          ? Response.json(course)
          : Response.json({ _tag: "VersionConflict", courseId: "sums", currentVersion: 4 }, { status: 409 })
      )
      return Effect.gen(function* () {
        const play = yield* HtmlPlay.make(StudioPage, { courseId: CourseId.make("sums") })
        yield* play.type(HtmlLocator.label("New skill"), "Carrying")
        yield* play.click(button("Add skill"))
        yield* play.click(button("Save"))
        yield* play.expect(Locator.text("Someone changed this map since you opened it", { exact: false })).toExist()
        yield* play.expect(Locator.text("One change not saved yet.")).toExist()
        const reads = api.sent.filter(({ method, path }) => method === "GET" && path === "/api/courses/sums").length
        yield* play.click(button("Reload map"))
        yield* play.expect(Locator.text("Every change is saved.")).toExist()
        expect(api.sent.filter(({ method, path }) => method === "GET" && path === "/api/courses/sums").length).toBe(
          reads + 1
        )
      }).pipe(Effect.provide(api.page))
    }
  )
})
