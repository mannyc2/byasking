import { describe, expect, it } from "@effect/vitest"
import { CourseId, SkillId } from "@tutor/domain"
import { Option } from "effect"
import {
  AUTH_CALLBACK,
  IosRoute,
  isPublic,
  parseDeepLink,
  returnRoute,
  signInRoute,
  SITE_ORIGIN,
  tabOf,
  tabRoot
} from "../src/routes.ts"
import { callbackFor } from "../src/services/signIn.ts"

const logic = CourseId.make("logic")
const opened = (url: string) => Option.getOrUndefined(parseDeepLink(url))

describe("deep links", () => {
  it("opens the magic link's callback with its token", () => {
    expect(opened(`${AUTH_CALLBACK}?token=stp_abc`)).toEqual(IosRoute.AuthCallback({ search: { token: "stp_abc" } }))
  })

  it("keeps where sign-in was asked from through the mail and back", () => {
    const back = `${callbackFor("/courses/logic?tab=map")}&token=t0k3n`
    expect(opened(back)).toEqual(
      IosRoute.AuthCallback({ search: { token: "t0k3n", return_to: "/courses/logic?tab=map" } })
    )
  })

  it("opens a course, a session and a reader passage from the app's scheme", () => {
    expect(opened("byasking://courses/logic")).toEqual(IosRoute.Course({ params: { courseId: logic } }))
    expect(opened("byasking://sessions/logic")).toEqual(IosRoute.Session({ params: { courseId: logic } }))
    expect(opened("byasking://reader/logic/meno?ref=81a")).toEqual(
      IosRoute.Reader({ params: { courseId: logic, sourceId: "meno" }, search: { ref: "81a" } })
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
    expect(opened("byasking://settings?tab=nudges")).toEqual(IosRoute.Settings({ search: { tab: "nudges" } }))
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
    expect(tabOf(IosRoute.Reader({ params: { courseId: logic, sourceId: "meno" }, search: {} }))).toBe("courses")
    expect(tabOf(IosRoute.Session({ params: { courseId: logic } }))).toBe("today")
    expect(tabOf(IosRoute.History())).toBe("history")
    expect(tabRoot("settings")).toEqual(IosRoute.Settings())
    expect(tabRoot("history")).toEqual(IosRoute.History())
  })
})
