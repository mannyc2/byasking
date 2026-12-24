import { CourseId } from "@tutor/domain"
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
    expect(parsed("/welcome")._tag).toBe("Landing")
    // The studio's own list of courses is gone, and its address opens the one list there is.
    expect(parsed("/studio")).toMatchObject({ _tag: "Courses", search: {} })
    expect(parsed("/studio/plato-meno")).toMatchObject({ _tag: "StudioCourse", params: { courseId: "plato-meno" } })
  })

  it("gives the front door and the studio their own addresses, apart from the courses'", () => {
    expect(AppRoute.Landing.href()).toBe("/welcome")
    expect(AppRoute.StudioCourse.href({ params: { courseId: CourseId.make("plato-meno") } })).toBe("/studio/plato-meno")
    expect(signInHref(AppRoute.Landing.href())).toBe("/sign-in?return_to=%2Fwelcome")
    // Only the EU is asked for by name.
    expect(signInHref("/", "e")).toBe("/sign-in?return_to=%2F&jurisdiction=e")
    expect(signInHref("/", "g")).toBe("/sign-in?return_to=%2F")
    expect(AppRoute.Settings.href({ search: { tab: "billing" } })).toBe("/settings?tab=billing")
    expect(AppRoute.Device.href({ search: { user_code: "WDJBMJHT" } })).toBe("/device?user_code=WDJBMJHT")
  })

  it("reads each page's search, and leaves a default out of the address", () => {
    expect(parsed("/history?course=logic&kind=wrong").search).toEqual({ course: "logic", kind: "wrong" })
    expect(parsed("/settings?tab=appearance").search).toEqual({ tab: "appearance" })
    expect(parsed("/settings?tab=billing").search).toEqual({ tab: "billing" })
    // The server's own link to the page names the code `code`.
    expect(parsed("/device?code=WDJB-MJHT")).toMatchObject({ _tag: "Device", search: { code: "WDJB-MJHT" } })
    expect(parsed("/device?user_code=WDJBMJHT").search).toEqual({ user_code: "WDJBMJHT" })
    expect(parsed("/sign-in?return_to=%2F&jurisdiction=e").search).toEqual({ return_to: "/", jurisdiction: "e" })
    expect(parsed("/reader/meno/jowett?ref=82b").search).toEqual({ ref: "82b" })
    expect(parsed("/courses?q=virtue").search).toEqual({ q: "virtue" })
    // A tab or kind that isn't one falls back to the first, rather than to a missing page.
    expect(parsed("/settings?tab=nowhere")).toMatchObject({ _tag: "Settings", search: { tab: "profile" } })
    expect(parsed("/history?kind=nonsense").search).toEqual({ kind: "all" })
    expect(AppRoute.Settings.href({ search: { tab: "profile" } })).toBe("/settings")
    expect(AppRoute.History.href({ search: { kind: "all", course: undefined } })).toBe("/history")
  })

  it("opens the right settings tab from a link to one that was renamed or joined to another", () => {
    const opened = (tab: string) => AppRoute.print(parsed(`/settings?tab=${tab}`))
    expect(opened("nudges")).toBe("/settings?tab=notifications")
    expect(["agents", "key", "tokens"].map(opened)).toEqual(Array(3).fill("/settings?tab=connections"))
    expect(["export", "delete"].map(opened)).toEqual(Array(2).fill("/settings?tab=data"))
    expect(opened("plan")).toBe("/settings?tab=billing")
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
      "/settings?tab=connections",
      "/settings?tab=billing",
      "/device",
      "/device?user_code=WDJBMJHT",
      "/welcome",
      "/studio/plato-meno"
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
      "/reader/meno",
      "/welcome/again",
      "/studio/Meno",
      "/studio/-meno",
      "/studio/meno/edit"
    ]) {
      expect(parsed(url)._tag, url).toBe("NotFound")
    }
  })
})
