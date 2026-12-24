import { describe, expect, it } from "@effect/vitest"
import { Agent } from "@tutor/domain"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { activityWords, type AgentTeaching, teacherWords, teachingKey, watchLabel } from "../src/logic.ts"
import * as native from "../src/native.ts"
import * as web from "../src/web.ts"
import { itOnPhone, itOnWeb, named, onPhone, onWeb } from "./support/hosts.ts"

const meno = (agent: Agent): AgentTeaching => ({ agent, course: "Plato's Meno", href: "/sessions/1" })

describe("what an agent teaching says", () => {
  it("names every agent and the course", () => {
    expect(Agent.literals.map((agent) => activityWords(meno(agent)))).toEqual([
      "Claude Code is teaching Plato's Meno now",
      "Claude is teaching Plato's Meno now",
      "Cursor is teaching Plato's Meno now",
      "ChatGPT is teaching Plato's Meno now",
      "The web tutor is teaching Plato's Meno now",
      "The hosted tutor is teaching Plato's Meno now",
      "Your agent is teaching Plato's Meno now"
    ])
  })

  it("leaves the course out where its name is already over the words", () => {
    expect(teacherWords(meno("claude_code"))).toBe("Claude Code is teaching this now")
  })

  it("gives each one a key of its own", () => {
    expect(new Set([teachingKey(meno("cursor"), 0), teachingKey(meno("cursor"), 1)]).size).toBe(2)
  })

  it("names its link by the course, since a page may list more than one", () => {
    expect(watchLabel(meno("cursor"))).toBe("Watch Plato's Meno")
  })
})

describe("AgentActivity on the web", () => {
  itOnWeb("lists every course being taught, with who's teaching and a Watch link named for it", function* () {
    const play = yield* onWeb((h) =>
      web.AgentActivity(h, {
        teaching: [meno("claude_code"), { agent: "cursor", course: "Euclid's Elements", href: "/sessions/2" }]
      })
    )
    yield* play.expect(Locator.text("Claude Code is teaching this now")).toExist()
    yield* play.expect(Locator.text("Cursor is teaching this now")).toExist()
    yield* play
      .expect(HtmlLocator.role("link", { name: "Watch Plato's Meno" }))
      .toHaveAttributes({ href: "/sessions/1" })
    yield* play
      .expect(HtmlLocator.role("link", { name: "Watch Euclid's Elements" }))
      .toHaveAttributes({ href: "/sessions/2" })
  })
})

describe("AgentActivity on iOS", () => {
  itOnPhone("names the Watch link for VoiceOver by the course", function* () {
    const play = yield* onPhone((h) => native.AgentActivity(h, { teaching: [meno("claude_ai")] }))
    yield* play.expect(Locator.text("Claude is teaching this now")).toExist()
    yield* play.expect(named("Watch Plato's Meno")).toExist()
  })
})
