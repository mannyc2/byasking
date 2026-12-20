import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { AppRoute, signInHref } from "../src/routes.ts"

const parsed = (url: string) => Option.getOrThrow(AppRoute.parse(url))

describe("routes", () => {
  it("gives each page its path", () => {
    expect(parsed("/")._tag).toBe("Today")
    expect(parsed("/courses")).toMatchObject({ _tag: "Courses", search: {} })
    expect(parsed("/courses/logic")).toMatchObject({ _tag: "Course", params: { courseId: "logic" } })
    expect(parsed("/courses/logic/skills/truth-tables")).toMatchObject({
      _tag: "Skill",
      params: { courseId: "logic", skillId: "truth-tables" }
    })
    expect(parsed("/sessions/meno")).toMatchObject({ _tag: "Session", params: { courseId: "meno" } })
    expect(parsed("/history")).toMatchObject({ _tag: "History", search: { kind: "all" } })
    expect(parsed("/reader/meno/jowett")).toMatchObject({
      _tag: "Reader",
      params: { courseId: "meno", sourceId: "jowett" }
    })
    expect(parsed("/settings")).toMatchObject({ _tag: "Settings", search: { tab: "profile" } })
  })

  it("reads each page's search, and leaves a default out of the address", () => {
    expect(parsed("/history?course=logic&kind=wrong").search).toEqual({ course: "logic", kind: "wrong" })
    expect(parsed("/settings?tab=appearance").search).toEqual({ tab: "appearance" })
    expect(parsed("/reader/meno/jowett?ref=82b").search).toEqual({ ref: "82b" })
    expect(parsed("/courses?q=virtue").search).toEqual({ q: "virtue" })
    // A tab or kind that isn't one falls back to the first, rather than to a missing page.
    expect(parsed("/settings?tab=nowhere")).toMatchObject({ _tag: "Settings", search: { tab: "profile" } })
    expect(parsed("/history?kind=nonsense").search).toEqual({ kind: "all" })
    expect(AppRoute.Settings.href({ search: { tab: "profile" } })).toBe("/settings")
    expect(AppRoute.History.href({ search: { kind: "all", course: undefined } })).toBe("/history")
  })

  it("prints the path it parses", () => {
    for (const url of [
      "/",
      "/courses",
      "/courses/logic",
      "/courses/logic/skills/truth-tables",
      "/sessions/meno",
      "/history",
      "/history?course=logic&kind=wrong",
      "/reader/meno/jowett?ref=82b",
      "/settings?tab=key"
    ]) {
      expect(AppRoute.print(parsed(url))).toBe(url)
    }
  })

  it("still opens a session from a link made before it moved", () => {
    expect(parsed("/session/meno")).toMatchObject({ _tag: "Session", params: { courseId: "meno" } })
    expect(parsed("/session/-meno")._tag).toBe("NotFound")
  })

  it("sends sign-in back to the page that asked", () => {
    expect(signInHref("/courses/logic")).toBe("/sign-in?return_to=%2Fcourses%2Flogic")
  })

  it("takes anything else, or an id that can't be one, for a page that doesn't exist", () => {
    for (const url of [
      "/nowhere",
      "/courses/Logic",
      "/courses/a%20b",
      "/courses/logic/skills/Truth",
      "/sessions/-meno",
      "/sessions/meno/x",
      "/reader/meno"
    ]) {
      expect(parsed(url)._tag, url).toBe("NotFound")
    }
  })
})
