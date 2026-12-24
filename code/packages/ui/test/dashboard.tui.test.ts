import { describe, expect, it } from "@effect/vitest"
import { Level } from "@tutor/domain"
import { DateTime, Effect } from "effect"
import { Locator } from "effect/ui/testing"
import * as logic from "../src/dashboard.logic.ts"
import * as Tui from "../src/dashboard.tui.ts"
import { type Sent, Terminal, inTerminal, itInTerminal, labelled, send } from "./support/hosts.ts"
import { now } from "./support/lesson.ts"
import { mapOptions } from "./support/skills.ts"

describe("SkillMap in a terminal", () => {
  it.effect("is the same skills as a graph and as a list, and each opens its own page", () => {
    const went: Array<string> = []
    return Effect.gen(function* () {
      const graph = yield* inTerminal((h) => Tui.SkillMap(h, mapOptions()))
      const list = yield* inTerminal((h) => Tui.SkillMap(h, mapOptions({ layout: "outline" })))
      for (const name of ["Recollection", "Virtue", "Knowledge"]) {
        expect(graph.root.text()).toContain(name)
        expect(list.root.text()).toContain(name)
      }
      expect(graph.root.text()).toContain("▼")
      expect(list.root.text()).not.toContain("▼")
      yield* graph.click(Locator.attr("href", "/skills/Virtue"))
      yield* list.click(Locator.attr("href", "/skills/Recollection"))
      expect(went).toEqual(["/skills/Virtue", "/skills/Recollection"])
    }).pipe(Effect.scoped, Effect.provide(Terminal(went)))
  })
})

describe("RaiseLevel in a terminal", () => {
  const raising = { skill: "Recollection", level: Level.make(2), onRequest: send("ask"), onReload: send("reload") }

  itInTerminal("asks, then says what's missing without colour", function* () {
    const raise = (state: logic.RaiseLevelState) => inTerminal((h) => Tui.RaiseLevel(h, { ...raising, state }))
    const idle = yield* raise({ _tag: "Idle" })
    yield* idle.click(logic.raiseButton({ ...raising, state: { _tag: "Idle" } })?.label ?? "")
    expect(idle.root.model()).toEqual(["ask"])
    const refused = yield* raise({
      _tag: "Refused",
      missing: {
        to: Level.make(3),
        requirements: [
          { words: "2 correct checks", met: true },
          { words: "A delayed check", met: false }
        ]
      }
    })
    expect(refused.root.text()).toContain("✓2 correct checks")
    expect(refused.root.text()).toContain("○A delayed check")
  })
})

describe("AppShell in a terminal", () => {
  const shell = (state: logic.ShellState, layout: logic.ShellLayout = "web") =>
    inTerminal((h) =>
      Tui.AppShell(
        h,
        {
          name: "Socratic Tutor",
          layout,
          state,
          keys: [{ key: "?", label: "Keys" }],
          nav: {
            label: "Main",
            items: [
              { key: "today", label: "Today", current: true, count: 4, counted: "due", href: "/" },
              { key: "history", label: "History", href: "/history" }
            ]
          }
        },
        { main: h.text.children("The page") }
      )
    )

  itInTerminal("numbers the places to go, with the count beside its place", function* () {
    const play = yield* shell({ _tag: "SignedIn" })
    const text = play.root.text()
    expect(text).toContain("Today14")
    expect(text).toContain("History2")
    expect(play.root.all(labelled("Today, 4 due"))).toHaveLength(1)
  })

  itInTerminal("hides the nav in a session and when nobody is signed in, and says when it's offline", function* () {
    const session = yield* shell({ _tag: "SignedIn" }, "session")
    expect(session.root.text()).not.toContain("History")
    const out = yield* shell({ _tag: "SignedOut", signIn: { label: "Sign in", href: "/login" } })
    expect(out.root.text()).toContain("Sign in")
    expect(out.root.text()).not.toContain("History")
    const offline = yield* shell({ _tag: "Offline" })
    expect(offline.root.text()).toContain(logic.OFFLINE_WORDS)
  })
})

const check: logic.EvidenceCheck = {
  key: "c1",
  question: "Where did the answer come from?",
  answer: "He already had it.",
  outcome: "correct",
  by: "claude_code",
  at: DateTime.subtract(now, { days: 1 }),
  status: { _tag: "Recorded" }
}
const controls: logic.CheckControls<Sent> = {
  key: "checks",
  now,
  menuOpen: null,
  onMenu: (key, open) => send(`menu ${key} ${open}`),
  onPick: (key, action) => send(`${action} ${key}`),
  detailsOpen: null,
  onDetails: (key, open) => send(`details ${key} ${open}`)
}

describe("EvidenceList in a terminal", () => {
  itInTerminal("opens a check's menu, and its Enter changes or removes the grade", function* () {
    const closed = yield* inTerminal((h) => Tui.EvidenceList(h, { ...controls, label: "Checks", checks: [check] }))
    expect(closed.root.text()).toContain("✓ ")
    yield* closed.click("⋯")
    expect(closed.root.model()).toEqual(["menu c1 true"])
    const open = yield* inTerminal((h) =>
      Tui.EvidenceList(h, { ...controls, menuOpen: "c1", label: "Checks", checks: [check] })
    )
    const items = logic.checkMenu({ ...controls, menuOpen: "c1" }, check).items
    yield* open.fire(Locator.tag("select"), "itemSelected", { index: items.length - 1, option: null })
    expect(open.root.model()).toEqual([`${items.at(-1)?.value} c1`])
  })
})

describe("CorrectGrade in a terminal", () => {
  itInTerminal("shows the learner's grade as theirs, beside the agent's, with Undo", function* () {
    const play = yield* inTerminal((h) =>
      Tui.CorrectGrade(h, {
        key: "grade",
        now,
        original: { outcome: "wrong", by: "claude_code", at: check.at },
        state: { _tag: "Corrected", to: "correct", at: now },
        onEdit: send("edit"),
        onPick: (outcome) => send(`pick ${outcome}`),
        onReason: (reason) => send(`reason ${reason}`),
        onSave: send("save"),
        onCancel: send("cancel"),
        onUndo: send("undo")
      })
    )
    expect(play.root.text()).toContain("You changed this to ◇ ")
    yield* play.click("Undo")
    expect(play.root.model()).toEqual(["undo"])
  })
})

describe("HistoryList in a terminal", () => {
  it.effect("opens a skill from the session that checked it", () => {
    const went: Array<string> = []
    const paradox = { key: "paradox", name: "Meno's paradox", href: "/skills/paradox", removed: 0 }
    const session = { key: "s1", course: "Meno", agent: "claude_code", at: check.at, minutes: 20 } as const
    return Effect.gen(function* () {
      const play = yield* inTerminal((h) =>
        Tui.HistoryList(h, {
          label: "History",
          now,
          state: { _tag: "Ready", sessions: [{ ...session, skills: [{ ...paradox, outcomes: ["wrong", "correct"] }] }] }
        })
      )
      const text = play.root.text()
      for (const words of ["Yesterday", "Claude Code taught for 20 minutes", "1 correct", "1 wrong"]) {
        expect(text).toContain(words)
      }
      yield* play.click("Meno's paradox")
      expect(went).toEqual(["/skills/paradox"])
    }).pipe(Effect.scoped, Effect.provide(Terminal(went)))
  })
})

describe("RetentionCurve in a terminal", () => {
  itInTerminal("draws the curve in braille under the sentence that says what it means", function* () {
    const options: logic.RetentionCurveOptions = {
      skill: "Recollection",
      now,
      state: {
        _tag: "Ready",
        points: Array.from({ length: 20 }, (_, day) => ({ day: day - 5, recall: Math.exp(-day / 40) })),
        next: DateTime.add(now, { days: 3 })
      }
    }
    const play = yield* inTerminal((h) => Tui.RetentionCurve(h, options))
    expect(play.root.text()).toContain(logic.retentionSummary(options))
    expect(play.root.text()).toMatch(/[\u2801-\u28ff]/)
  })
})
