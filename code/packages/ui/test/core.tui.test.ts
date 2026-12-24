import { OpenTuiPlay } from "@effect/ui-opentui/testing"
import { describe, expect, it } from "@effect/vitest"
import { Level } from "@tutor/domain"
import { DateTime, Effect } from "effect"
import { type MessageLog } from "effect/ui"
import * as logic from "../src/logic.ts"
import * as Tui from "../src/tui.ts"
import { Terminal, inTerminal, itInTerminal, labelled, send } from "./support/hosts.ts"
import { now } from "./support/lesson.ts"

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
  itInTerminal("opens its readings with c, and Escape puts them away", function* () {
    const play = yield* OpenTuiPlay.make(Tui.StatedGuessComponent, props)
    yield* play.pressKey("c")
    expect(heard(play.root)).toEqual([logic.StatedGuessMessage.PressedChange()])
    yield* play.expect(labelled("Half knowing")).toBeFocused()
    yield* play.pressKey("escape")
    expect(heard(play.root).at(-1)).toEqual(logic.StatedGuessMessage.PressedCancel())
    expect(play.root.model()).toMatchObject({ choosing: false })
  })

  itInTerminal("sends the shared PickedReading", function* () {
    const play = yield* OpenTuiPlay.make(Tui.StatedGuessComponent, props)
    yield* play.pressKey("c")
    yield* play.click("A lucky guess")
    expect(heard(play.root).at(-1)).toEqual(logic.StatedGuessMessage.PickedReading({ value: "guess" }))
    expect(play.root.model()).toEqual({ choosing: false, before: "half" })
  })

  itInTerminal("says why with w, and offers no word for it", function* () {
    const play = yield* inTerminal((h) =>
      Tui.StatedGuess(h, { key: "guess", ...props, onChange: (value) => send(`changed ${value}`), onWhy: send("why") })
    )
    expect(play.root.text()).not.toMatch(/why/i)
    yield* play.pressKey("w")
    yield* play.pressKey("c")
    yield* play.click("A lucky guess")
    expect(play.root.model()).toEqual(["why", "changed guess"])
  })

  itInTerminal("leaves the keys alone on a screen with several", function* () {
    const play = yield* inTerminal((h) =>
      Tui.StatedGuess(h, { key: "guess", ...props, hotkeys: false, onChange: send, onWhy: send("why") })
    )
    yield* play.click("Change")
    yield* play.click("A lucky guess")
    expect(play.root.model()).toEqual(["guess"])
  })
})

describe("Caption in a terminal", () => {
  itInTerminal("keeps the place of a word still to come, and marks a phrase once it's reached", function* () {
    const says = ["It rests on ", { text: "the first premise", signal: { link: "link1" } }, "."] as const
    const draw = (revealed: number) => inTerminal((h) => Tui.Caption(h, { says, voice: "said", revealed }))
    const early = yield* draw(2)
    expect(early.root.text()).toBe("It rests on   the first premise.")
    const late = yield* draw(6)
    expect(late.root.text()).toBe("It rests on ① the first premise.")
  })
})

describe("ConfirmDialog in a terminal", () => {
  itInTerminal("starts on the way out, and Enter there keeps everything", function* () {
    const play = yield* inTerminal((h) =>
      Tui.ConfirmDialog(h, {
        key: "delete",
        open: true,
        title: "Delete this course?",
        recovery: "You can't undo this.",
        confirm: "Delete course",
        losses: ["3 skills", "12 checks"],
        onConfirm: send("deleted"),
        onClose: send("kept")
      })
    )
    yield* play.expect(labelled("Cancel")).toBeFocused()
    yield* play.pressKey("return")
    yield* play.pressKey("escape")
    yield* play.click("Delete course")
    expect(play.root.model()).toEqual(["kept", "kept", "deleted"])
  })
})

describe("TodayScreen in a terminal", () => {
  it.effect("starts the reviews with Enter alone, and opens a course from its row", () => {
    const went: Array<string> = []
    return Effect.gen(function* () {
      const play = yield* inTerminal((h) =>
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
                at: DateTime.subtract(now, { days: 2 }),
                href: "/sessions/meno?review=a"
              }
            ]
          },
          courses: [{ key: "meno", title: "Plato's Meno", href: "/courses/meno", nextSkill: "Virtue" }],
          onShowAll: send("all"),
          onConnect: send("connect"),
          coursesHref: "/courses"
        })
      )
      yield* play.pressKey("return")
      expect(went).toEqual(["/sessions/meno?review=a"])
      expect(play.root.text()).toMatch(/▓▓░/)
      yield* play.click(labelled("Plato's Meno"))
      expect(went).toEqual(["/sessions/meno?review=a", "/courses/meno"])
    }).pipe(Effect.scoped, Effect.provide(Terminal(went)))
  })
})

describe("DataList in a terminal", () => {
  itInTerminal("asks for more, and holds its place while it loads", function* () {
    const more = yield* inTerminal((h) =>
      Tui.DataList(h, { label: "Checks", more: { count: 3, onMore: send("more") } }, [{ key: "a", title: "A" }])
    )
    yield* more.click("Show 3 more")
    expect(more.root.model()).toEqual(["more"])
    const loading = yield* inTerminal((h) => Tui.DataList(h, { label: "Checks", loading: true }, []))
    expect(loading.root.text()).toBe("")
  })
})

describe("WhyPanel in a terminal", () => {
  itInTerminal("says the claim, what it rests on and who made it, and Escape closes it", function* () {
    const play = yield* inTerminal((h) =>
      Tui.WhyPanel(h, {
        key: "why",
        open: true,
        onClose: send("closed"),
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
  })
})
