import { describe, expect, it } from "@effect/vitest"
import { APP_CALLBACK } from "@tutor/core/emailLink"
import { SourceId } from "@tutor/core/ports/CorpusSearch"
import { CourseId, SkillId } from "@tutor/domain"
import { Option } from "effect"
import {
  IosRoute,
  isPublic,
  parseDeepLink,
  returnRoute,
  signInRoute,
  SITE_ORIGIN,
  tabOf,
  tabRoot
} from "../src/routes.ts"

const logic = CourseId.make("logic")
const opened = (url: string) => Option.getOrUndefined(parseDeepLink(url))

describe("deep links", () => {
  it("opens the mailed link's callback with its code and the screen it was asked from", () => {
    expect(opened(`${APP_CALLBACK}?code=c0de`)).toEqual(IosRoute.AuthCallback({ search: { code: "c0de" } }))
    expect(opened(`${APP_CALLBACK}?code=c0de&return_to=%2Fcourses%2Flogic%3Ftab%3Dmap`)).toEqual(
      IosRoute.AuthCallback({ search: { code: "c0de", return_to: "/courses/logic?tab=map" } })
    )
  })

  it("takes no token from a link, so nobody can sign a phone in as themselves", () => {
    expect(opened(`${APP_CALLBACK}?token=stp_someone_elses`)).toEqual(IosRoute.AuthCallback({ search: {} }))
  })

  it("opens a course, a session and a reader passage from the app's scheme", () => {
    expect(opened("byasking://courses/logic")).toEqual(IosRoute.Course({ params: { courseId: logic } }))
    expect(opened("byasking://sessions/logic")).toEqual(IosRoute.Session({ params: { courseId: logic } }))
    expect(opened("byasking://reader/logic/meno?ref=81a")).toEqual(
      IosRoute.Reader({ params: { courseId: logic, sourceId: SourceId.make("meno") }, search: { ref: "81a" } })
    )
  })

  it("opens the same screens from the site's Universal Links", () => {
    expect(opened(`${SITE_ORIGIN}/courses/logic/skills/validity`)).toEqual(
      IosRoute.Skill({ params: { courseId: logic, skillId: SkillId.make("validity") } })
    )
    expect(opened(`${SITE_ORIGIN}/courses?start=logic`)).toEqual(IosRoute.Courses({ search: { start: logic } }))
  })

  it("follows the old session links to the new place", () => {
    expect(opened("byasking://session/logic")).toEqual(IosRoute.Session({ params: { courseId: logic } }))
  })

  it("turns away a link that isn't the app's, and draws a bad id as a screen that isn't there", () => {
    expect(opened("https://example.com/courses/logic")).toBeUndefined()
    expect(opened("byasking://courses/Not A Course")?._tag).toBe("NotFound")
  })

  it("reads History's filters and Settings' section from a link", () => {
    expect(opened("byasking://history?course=logic&kind=wrong")).toEqual(
      IosRoute.History({ search: { course: logic, kind: "wrong" } })
    )
    const notifications = IosRoute.Settings({ search: { tab: "notifications" } })
    expect(opened("byasking://settings?tab=notifications")).toEqual(notifications)
    // Links made while it was called Nudges.
    expect(opened("byasking://settings?tab=nudges")).toEqual(notifications)
  })

  it("opens the site's settings links, whose tabs have other names", () => {
    const section = (tab: string) => opened(`https://tutor.byasking.com/settings?tab=${tab}`)
    expect(section("billing")).toEqual(IosRoute.Settings({ search: { tab: "plan" } }))
    expect(section("connections")).toEqual(IosRoute.Settings({ search: { tab: "agents" } }))
    expect(section("data")).toEqual(IosRoute.Settings({ search: { tab: "export" } }))
    expect(IosRoute.Settings.href({ search: { tab: "plan" } })).toBe("/settings?tab=plan")
  })
})

describe("the sign-in gate", () => {
  it("lets only sign-in and its callback open signed out", () => {
    expect(isPublic(IosRoute.SignIn())).toBe(true)
    expect(isPublic(IosRoute.AuthCallback({ search: {} }))).toBe(true)
    expect(isPublic(IosRoute.Today())).toBe(false)
  })

  it("remembers a screen to come back to, but not Today", () => {
    expect(signInRoute("/courses/logic")).toEqual(IosRoute.SignIn({ search: { return_to: "/courses/logic" } }))
    expect(signInRoute("/")).toEqual(IosRoute.SignIn())
  })

  it("comes back to an app screen only: never sign-in again, another site, or nowhere", () => {
    expect(returnRoute("/courses/logic")).toEqual(IosRoute.Course({ params: { courseId: logic } }))
    expect(returnRoute("/sign-in")).toEqual(IosRoute.Today())
    expect(returnRoute("https://evil.example/")).toEqual(IosRoute.Today())
    expect(returnRoute("/nowhere/at/all")).toEqual(IosRoute.Today())
    expect(returnRoute(undefined)).toEqual(IosRoute.Today())
  })
})

describe("tabs", () => {
  it("puts each screen under its tab, and opens each tab at its first screen", () => {
    expect(tabOf(IosRoute.Skill({ params: { courseId: logic, skillId: SkillId.make("validity") } }))).toBe("courses")
    expect(tabOf(IosRoute.Reader({ params: { courseId: logic, sourceId: SourceId.make("meno") }, search: {} }))).toBe(
      "courses"
    )
    expect(tabOf(IosRoute.Session({ params: { courseId: logic } }))).toBe("today")
    expect(tabOf(IosRoute.History())).toBe("history")
    expect(tabRoot("settings")).toEqual(IosRoute.Settings())
    expect(tabRoot("history")).toEqual(IosRoute.History())
  })
})
