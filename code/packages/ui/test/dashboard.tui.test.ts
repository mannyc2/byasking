import { OpenTui } from "@effect/ui-opentui"
import { OpenTuiPlay } from "@effect/ui-opentui/testing"
import { describe, expect, it } from "@effect/vitest"
import { FollowLink } from "@tutor/design-system/tui"
import { Level } from "@tutor/domain"
import { DateTime, Effect, Layer, Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Locator, TestHost } from "effect/ui/testing"
import * as logic from "../src/dashboard.logic.ts"
import * as Tui from "../src/dashboard.tui.ts"

const Said = UiSchema.TaggedEnum({ Said: { what: Schema.String } })
type Said = typeof Said.Type
const say = (what: string): Said => Said.Said({ what })

/** Draws one view on the test host, and keeps what it says. */
const show = <R>(view: (h: OpenTui.H<Said>) => OpenTui.NoTextInput<Said, R>) =>
  OpenTuiPlay.make(
    OpenTui.component({ name: "Shown", model: Schema.Array(Schema.String), message: Said }).make({
      init: () => [],
      update: ($, { what }) => [...$.model, what],
      view: (h): View.Content<Said, R> => h.box.children(view(h))
    }),
    {}
  )

const named = (name: string) => Locator.attr("aria-label", name)
const now = DateTime.makeZonedUnsafe("2026-12-19T10:20:00Z", { timeZone: "Europe/Athens" })

/** Links say where they'd go, since no router is here to follow them. */
const followed = (log: Array<string>) =>
  Effect.provide(
    Layer.merge(
      TestHost.layer(),
      FollowLink.toLayer(({ href }) => Effect.sync(() => void log.push(href)))
    )
  )
const headless = followed([])

const skill = (name: string, state: logic.MapSkill["state"], own = false): logic.MapSkill => ({
  key: name,
  name,
  href: `/skills/${name}`,
  state,
  level: Level.make(2),
  due: null,
  own
})

const map = (o: Partial<logic.SkillMapOptions<Said>> = {}): logic.SkillMapOptions<Said> => ({
  key: "map",
  label: "The skills of Meno",
  layout: "graph",
  now,
  skills: [skill("Recollection", "due", true), skill("Virtue", "mastered"), skill("Knowledge", "locked")],
  edges: [{ from: "Virtue", to: "Knowledge" }],
  ...o
})

describe("SkillMap in a terminal", () => {
  it.effect("is the same skills as a graph and as a list, and each opens its own page", () => {
    const went: Array<string> = []
    return Effect.gen(function* () {
      const graph = yield* show((h) => Tui.SkillMap(h, map()))
      const list = yield* show((h) => Tui.SkillMap(h, map({ layout: "outline" })))
      for (const name of ["Recollection", "Virtue", "Knowledge"]) {
        expect(graph.root.text()).toContain(name)
        expect(list.root.text()).toContain(name)
      }
      expect(graph.root.text()).toContain("▼")
      expect(list.root.text()).not.toContain("▼")
      yield* graph.click(Locator.attr("href", "/skills/Virtue"))
      yield* list.click(Locator.attr("href", "/skills/Recollection"))
      expect(went).toEqual(["/skills/Virtue", "/skills/Recollection"])
    }).pipe(Effect.scoped, followed(went))
  })
})

describe("RaiseLevel in a terminal", () => {
  const raising = { skill: "Recollection", level: Level.make(2), onRequest: say("ask"), onReload: say("reload") }

  it.effect("asks, then says what's missing without colour", () =>
    Effect.gen(function* () {
      const raise = (state: logic.RaiseLevelState) => show((h) => Tui.RaiseLevel(h, { ...raising, state }))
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
    }).pipe(Effect.scoped, headless)
  )
})

describe("AppShell in a terminal", () => {
  const shell = (state: logic.ShellState, layout: logic.ShellLayout = "web") =>
    show((h) =>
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

  it.effect("numbers the places to go, with the count beside its place", () =>
    Effect.gen(function* () {
      const play = yield* shell({ _tag: "SignedIn" })
      const text = play.root.text()
      expect(text).toContain("Today14")
      expect(text).toContain("History2")
      expect(play.root.all(named("Today, 4 due"))).toHaveLength(1)
    }).pipe(Effect.scoped, headless)
  )

  it.effect("hides the nav in a session and when nobody is signed in, and says when it's offline", () =>
    Effect.gen(function* () {
      const session = yield* shell({ _tag: "SignedIn" }, "session")
      expect(session.root.text()).not.toContain("History")
      const out = yield* shell({ _tag: "SignedOut", signIn: { label: "Sign in", href: "/login" } })
      expect(out.root.text()).toContain("Sign in")
      expect(out.root.text()).not.toContain("History")
      const offline = yield* shell({ _tag: "Offline" })
      expect(offline.root.text()).toContain(logic.OFFLINE_WORDS)
    }).pipe(Effect.scoped, headless)
  )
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
const controls: logic.CheckControls<Said> = {
  key: "checks",
  now,
  menuOpen: null,
  onMenu: (key, open) => say(`menu ${key} ${open}`),
  onPick: (key, action) => say(`${action} ${key}`),
  detailsOpen: null,
  onDetails: (key, open) => say(`details ${key} ${open}`)
}

describe("EvidenceList in a terminal", () => {
  it.effect("opens a check's menu, and its Enter changes or removes the grade", () =>
    Effect.gen(function* () {
      const closed = yield* show((h) => Tui.EvidenceList(h, { ...controls, label: "Checks", checks: [check] }))
      expect(closed.root.text()).toContain("✓ ")
      yield* closed.click("⋯")
      expect(closed.root.model()).toEqual(["menu c1 true"])
      const open = yield* show((h) =>
        Tui.EvidenceList(h, { ...controls, menuOpen: "c1", label: "Checks", checks: [check] })
      )
      const items = logic.checkMenu({ ...controls, menuOpen: "c1" }, check).items
      yield* open.fire(Locator.tag("select"), "itemSelected", { index: items.length - 1, option: null })
      expect(open.root.model()).toEqual([`${items.at(-1)?.value} c1`])
    }).pipe(Effect.scoped, headless)
  )
})

describe("CorrectGrade in a terminal", () => {
  it.effect("shows the learner's grade as theirs, beside the agent's, with Undo", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Tui.CorrectGrade(h, {
          key: "grade",
          now,
          original: { outcome: "wrong", by: "claude_code", at: check.at },
          state: { _tag: "Corrected", to: "correct", at: now },
          onEdit: say("edit"),
          onPick: (outcome) => say(`pick ${outcome}`),
          onReason: (reason) => say(`reason ${reason}`),
          onSave: say("save"),
          onCancel: say("cancel"),
          onUndo: say("undo")
        })
      )
      expect(play.root.text()).toContain("You changed this to ◇ ")
      yield* play.click("Undo")
      expect(play.root.model()).toEqual(["undo"])
    }).pipe(Effect.scoped, headless)
  )
})

describe("HistoryList in a terminal", () => {
  it.effect("replays a session from its row", () => {
    const went: Array<string> = []
    return Effect.gen(function* () {
      const play = yield* show((h) =>
        Tui.HistoryList(h, {
          ...controls,
          label: "History",
          state: {
            _tag: "Ready",
            entries: [
              { _tag: "Check", check: { ...check, skill: "Recollection", course: "Meno" } },
              {
                _tag: "Session",
                session: {
                  key: "s1",
                  course: "Meno",
                  agent: "claude_code",
                  at: check.at,
                  minutes: 20,
                  skills: 2,
                  replay: "/sessions/meno?replay=s1"
                }
              }
            ]
          }
        })
      )
      expect(play.root.text()).toContain("Yesterday")
      yield* play.click("Replay")
      expect(went).toEqual(["/sessions/meno?replay=s1"])
    }).pipe(Effect.scoped, followed(went))
  })
})

describe("RetentionCurve in a terminal", () => {
  it.effect("draws the curve in braille under the sentence that says what it means", () =>
    Effect.gen(function* () {
      const options: logic.RetentionCurveOptions = {
        skill: "Recollection",
        now,
        state: {
          _tag: "Ready",
          points: Array.from({ length: 20 }, (_, day) => ({ day: day - 5, recall: Math.exp(-day / 40) })),
          next: DateTime.add(now, { days: 3 })
        }
      }
      const play = yield* show((h) => Tui.RetentionCurve(h, options))
      expect(play.root.text()).toContain(logic.retentionSummary(options))
      expect(play.root.text()).toMatch(/[\u2801-\u28ff]/)
    }).pipe(Effect.scoped, headless)
  )
})
