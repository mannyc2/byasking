import { OpenTui } from "@effect/ui-opentui"
import { OpenTuiPlay } from "@effect/ui-opentui/testing"
import { describe, expect, it } from "@effect/vitest"
import { FollowLink } from "@tutor/design-system/tui"
import { Level } from "@tutor/domain"
import { DateTime, Effect, Layer, Schema } from "effect"
import { type MessageLog, UiSchema, type View } from "effect/ui"
import { Locator, TestHost } from "effect/ui/testing"
import * as logic from "../src/logic.ts"
import * as Tui from "../src/tui.ts"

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

/** The messages a component got, by name and with what they carry. */
const heard = (root: { readonly log: () => ReadonlyArray<MessageLog.Entry> }) =>
  root.log().flatMap((entry) => (entry._tag === "Update" ? [entry.message] : []))

const props: logic.StatedGuessProps = {
  lead: "I read your example as",
  value: "half",
  readings: [
    { value: "half", words: "half knowing" },
    { value: "guess", words: "a lucky guess" }
  ]
}

describe("StatedGuess in a terminal", () => {
  it.effect("opens its readings with c, and Escape puts them away", () =>
    Effect.gen(function* () {
      const play = yield* OpenTuiPlay.make(Tui.StatedGuessComponent, props)
      yield* play.pressKey("c")
      expect(heard(play.root)).toEqual([logic.StatedGuessMessage.PressedChange()])
      yield* play.expect(named("Half knowing")).toBeFocused()
      yield* play.pressKey("escape")
      expect(heard(play.root).at(-1)).toEqual(logic.StatedGuessMessage.PressedCancel())
      expect(play.root.model()).toMatchObject({ choosing: false })
    }).pipe(Effect.scoped, headless)
  )

  it.effect("sends the shared PickedReading", () =>
    Effect.gen(function* () {
      const play = yield* OpenTuiPlay.make(Tui.StatedGuessComponent, props)
      yield* play.pressKey("c")
      yield* play.click("A lucky guess")
      expect(heard(play.root).at(-1)).toEqual(logic.StatedGuessMessage.PickedReading({ value: "guess" }))
      expect(play.root.model()).toEqual({ choosing: false, before: "half" })
    }).pipe(Effect.scoped, headless)
  )

  it.effect("says why with w, and offers no word for it", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Tui.StatedGuess(h, { key: "guess", ...props, onChange: (value) => say(`changed ${value}`), onWhy: say("why") })
      )
      expect(play.root.text()).not.toMatch(/why/i)
      yield* play.pressKey("w")
      yield* play.pressKey("c")
      yield* play.click("A lucky guess")
      expect(play.root.model()).toEqual(["why", "changed guess"])
    }).pipe(Effect.scoped, headless)
  )

  it.effect("leaves the keys alone on a screen with several", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Tui.StatedGuess(h, { key: "guess", ...props, hotkeys: false, onChange: say, onWhy: say("why") })
      )
      yield* play.click("Change")
      yield* play.click("A lucky guess")
      expect(play.root.model()).toEqual(["guess"])
    }).pipe(Effect.scoped, headless)
  )
})

describe("Caption in a terminal", () => {
  it.effect("keeps the place of a word still to come, and marks a phrase once it's reached", () =>
    Effect.gen(function* () {
      const says = ["It rests on ", { text: "the first premise", signal: { link: "link1" } }, "."] as const
      const draw = (revealed: number) => show((h) => Tui.Caption(h, { says, voice: "said", revealed }))
      const early = yield* draw(2)
      expect(early.root.text()).toBe("It rests on   the first premise.")
      const late = yield* draw(6)
      expect(late.root.text()).toBe("It rests on ① the first premise.")
    }).pipe(Effect.scoped, headless)
  )
})

describe("ConfirmDialog in a terminal", () => {
  it.effect("starts on the way out, and Enter there keeps everything", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Tui.ConfirmDialog(h, {
          key: "delete",
          open: true,
          title: "Delete this course?",
          recovery: "You can't undo this.",
          confirm: "Delete course",
          losses: ["3 skills", "12 checks"],
          onConfirm: say("deleted"),
          onClose: say("kept")
        })
      )
      yield* play.expect(named("Cancel")).toBeFocused()
      yield* play.pressKey("return")
      yield* play.pressKey("escape")
      yield* play.click("Delete course")
      expect(play.root.model()).toEqual(["kept", "kept", "deleted"])
    }).pipe(Effect.scoped, headless)
  )
})

describe("TodayScreen in a terminal", () => {
  it.effect("starts the reviews with Enter alone, and opens a course from its row", () => {
    const went: Array<string> = []
    return Effect.gen(function* () {
      const play = yield* show((h) =>
        Tui.TodayScreen(h, {
          now,
          teaching: [],
          agent: "claude_code",
          reviews: {
            due: 4,
            overdue: 1,
            next: null,
            oldest: [
              {
                key: "a",
                skill: "Recollection",
                course: "Plato's Meno",
                level: Level.make(2),
                at: DateTime.subtract(now, { days: 2 })
              }
            ]
          },
          courses: [{ key: "meno", title: "Plato's Meno", href: "/courses/meno", nextSkill: "Virtue" }],
          onStart: say("started"),
          onConnect: say("connect")
        })
      )
      yield* play.pressKey("return")
      expect(play.root.model()).toEqual(["started"])
      expect(play.root.text()).toMatch(/▓▓░/)
      yield* play.click(named("Plato's Meno"))
      expect(went).toEqual(["/courses/meno"])
    }).pipe(Effect.scoped, followed(went))
  })
})

describe("DataList in a terminal", () => {
  it.effect("asks for more, and holds its place while it loads", () =>
    Effect.gen(function* () {
      const more = yield* show((h) =>
        Tui.DataList(h, { label: "Checks", more: { count: 3, onMore: say("more") } }, [{ key: "a", title: "A" }])
      )
      yield* more.click("Show 3 more")
      expect(more.root.model()).toEqual(["more"])
      const loading = yield* show((h) => Tui.DataList(h, { label: "Checks", loading: true }, []))
      expect(loading.root.text()).toBe("")
    }).pipe(Effect.scoped, headless)
  )
})

describe("WhyPanel in a terminal", () => {
  it.effect("says the claim, what it rests on and who made it, and Escape closes it", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Tui.WhyPanel(h, {
          key: "why",
          open: true,
          onClose: say("closed"),
          content: {
            _tag: "Ready",
            claim: "You said you had half of it.",
            evidence: [{ quote: "It was on the tip of my tongue", from: "Your answer" }],
            made: { by: "claude_code", at: now, now }
          }
        })
      )
      const text = play.root.text()
      expect(text).toContain("You said you had half of it.")
      expect(text).toContain("“It was on the tip of my tongue”")
      expect(text).toContain("Claude Code")
      yield* play.pressKey("escape")
      expect(play.root.model()).toEqual(["closed"])
    }).pipe(Effect.scoped, headless)
  )
})
