import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { AppRoute } from "../src/routes.ts"

const parsed = (url: string) => Option.getOrThrow(AppRoute.parse(url))

describe("routes", () => {
  it("gives each page its path", () => {
    expect(parsed("/")._tag).toBe("Today")
    expect(parsed("/settings")._tag).toBe("Settings")
    expect(parsed("/courses/logic")).toMatchObject({ _tag: "Course", params: { courseId: "logic" } })
    expect(parsed("/session/meno")).toMatchObject({ _tag: "Session", params: { courseId: "meno" } })
  })

  it("prints the path it parses", () => {
    for (const url of ["/", "/settings", "/courses/logic", "/session/meno"]) {
      expect(AppRoute.print(parsed(url))).toBe(url)
    }
  })

  it("takes anything else, or a course id that can't be one, for a page that doesn't exist", () => {
    for (const url of [
      "/nowhere",
      "/courses",
      "/courses/Logic",
      "/courses/a%20b",
      "/session/-meno",
      "/session/meno/x"
    ]) {
      expect(parsed(url)._tag, url).toBe("NotFound")
    }
  })
})
