import { OpenTui } from "@effect/ui-opentui"
import { OpenTuiPlay } from "@effect/ui-opentui/testing"
import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Layer, Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Locator, TestHost } from "effect/ui/testing"
import { type Signal, State } from "../src/options/index.ts"
import * as Tui from "../src/tui/index.ts"
import { ansi256 } from "../src/tui/theme.ts"
import { dark, light } from "../src/tokens.ts"

const Sent = UiSchema.TaggedEnum({
  Pressed: {},
  Picked: { value: Schema.String },
  Typed: { value: Schema.String },
  Toggled: { open: Schema.Boolean },
  Closed: {}
})
type Sent = typeof Sent.Type

/** Draws one view on the test host, and keeps what it sends. */
const show = <R = never>(view: (h: OpenTui.H<Sent>) => OpenTui.NoTextInput<Sent, R>) =>
  OpenTuiPlay.make(
    OpenTui.component({ name: "Shown", model: Schema.Array(Sent), message: Sent }).make({
      init: () => [],
      update: ($, message) => [...$.model, message],
      view: (h): View.Content<Sent, R> => h.box.children(view(h))
    }),
    {}
  )

const followed: Array<string> = []
const headless = Effect.provide(
  Layer.merge(
    TestHost.layer(),
    Tui.FollowLink.toLayer(({ href }) => Effect.sync(() => void followed.push(href)))
  )
)

const named = (name: string) => Locator.attr("aria-label", name)

/** Every run of text on the screen, as its own line. */
const linesOf = (node: TestHost.TestNode): ReadonlyArray<string> =>
  node._tag === "Text" ? [] : node.tag === "text" ? [Locator.textOf(node)] : node.children.flatMap(linesOf)

/** Decision 14: facts are kept apart by space and labels, never by a character between them. */
const separator = /\S\s+(·|•|\||\/|—|–|-)\s+\S/

const at = DateTime.makeZonedUnsafe("2026-12-20T09:00:00Z", { timeZone: "UTC" })

describe("a terminal's colours", () => {
  it("come from the tokens, light and dark", () => {
    expect(Tui.paint(Tui.palettes.light, Tui.color.text)).toMatchObject({ hex: light.neutral.text })
    expect(Tui.paint(Tui.palettes.dark, Tui.color.ground)).toMatchObject({ hex: dark.neutral.ground })
  })

  it("fall back to the 256 a terminal has, and to none", () => {
    expect(Tui.colorDepth({ COLORTERM: "truecolor", TERM: "xterm-256color" })).toBe("truecolor")
    expect(Tui.colorDepth({ TERM: "xterm-256color" })).toBe("ansi256")
    expect(Tui.colorDepth({ COLORTERM: "truecolor", TERM: "xterm-256color", NO_COLOR: "1" })).toBe("mono")
    const few = Tui.paletteOf("light", "ansi256")
    const all = Tui.paletteOf("light", "truecolor")
    expect(Object.keys(few.colors)).toEqual(Object.keys(all.colors))
    expect(few.colors).not.toEqual(all.colors)
  })

  it.each(["light", "dark"] as const)("have every %s role from tokens.ts, at every depth", (name) => {
    const theme = name === "light" ? light : dark
    for (const depth of ["truecolor", "ansi256", "mono"] as const) {
      const { colors } = Tui.paletteOf(name, depth)
      for (const [role, hex] of Object.entries(theme.neutral)) {
        if (role !== "scrim") expect(colors[`@${role}`]?.hex).toBe(hex)
      }
      for (const [kind, parts] of Object.entries(theme.signal)) {
        for (const [part, hex] of Object.entries(parts)) {
          // With no colour a hue is ink on the recessed grey, and its glyph says which it is.
          const plain = part === "fill" ? theme.neutral.sunken : theme.neutral.text
          expect(colors[`@${kind}.${part}`]?.hex).toBe(depth === "mono" ? plain : hex)
        }
      }
      for (const { hex, index } of Object.values(colors)) {
        expect(index).toBe(depth === "truecolor" ? undefined : ansi256(hex))
      }
    }
  })
})

describe("a signal in a terminal", () => {
  it("has a glyph of its own, so no state is told by colour alone", () => {
    const signals: ReadonlyArray<Signal> = [
      ...State.literals.map((state) => ({ state })),
      { link: "link1" },
      { link: "link2" },
      { link: "link3" }
    ]
    const glyphs = signals.map(Tui.signalMarks)
    expect(glyphs).toEqual(["✓", "✕", "◆", "◇", "①", "②", "③"])
  })

  it.effect("is drawn before the words it marks", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Tui.Text(h).children("You read it as ", Tui.Mark(h, { state: "own" }).children("half knowing"), ".")
      )
      expect(play.root.text()).toBe("You read it as ◇ half knowing.")
    }).pipe(Effect.scoped, headless)
  )

  it.effect("sits beside a node's words, and a picked node says so", () =>
    Effect.gen(function* () {
      const play = yield* show((h) => [
        Tui.Node(h, { label: "It claims a rule", signal: { state: "attention" } }).key("a"),
        Tui.Node(h, { label: "It names a case", selected: true, onPress: Sent.Pressed() }).key("b")
      ])
      expect(play.root.text()).toContain("◆It claims a rule")
      const picked = play.root.get(named("It names a case"))
      expect(picked).toMatchObject({ props: { title: ` ${Tui.PICKED} `, borderStyle: "heavy" } })
      yield* play.click("It names a case")
      expect(play.root.model()).toEqual([Sent.Pressed()])
    }).pipe(Effect.scoped, headless)
  )
})

describe("things to press", () => {
  it.effect("are pressed with Enter and Space, and show their key", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Tui.Pressable(h, { label: "Start review", shortcut: "Enter", onPress: Sent.Pressed() }).focused(true)
      )
      expect(play.root.text()).toBe("Start reviewEnter")
      yield* play.pressKey("return")
      yield* play.pressKey("space")
      yield* play.pressKey("x")
      yield* play.expectIgnored()
      expect(play.root.model()).toEqual([Sent.Pressed(), Sent.Pressed()])
    }).pipe(Effect.scoped, headless)
  )

  it.effect("take no keyboard while they're off", () =>
    Effect.gen(function* () {
      const play = yield* show((h) => Tui.Pressable(h, { label: "Send", disabled: true, onPress: Sent.Pressed() }))
      expect(play.root.get(named("Send"))).toMatchObject({ handlers: {} })
    }).pipe(Effect.scoped, headless)
  )

  it.effect("go where they point, whether a link is words or a whole row", () =>
    Effect.gen(function* () {
      followed.length = 0
      const play = yield* show((h) => [
        Tui.NavLink(h, { label: "Courses", href: "/courses" }),
        Tui.LinkBox(h, { label: "Meno", href: "/courses/meno" }, Tui.Text(h).children("Plato's Meno"))
      ])
      yield* play.click("Courses")
      yield* play.click("Plato's Meno")
      expect(followed).toEqual(["/courses", "/courses/meno"])
    }).pipe(Effect.scoped, headless)
  )

  it.effect("open a menu whose Enter picks and whose Escape closes", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Tui.Menu(h, {
          key: "steer",
          label: "Steer the tutor",
          open: true,
          items: [
            { value: "harder", label: "Harder" },
            { value: "easier", label: "Easier" }
          ],
          onToggle: (open) => Sent.Toggled({ open }),
          onPick: (value) => Sent.Picked({ value })
        })
      )
      yield* play.fire(Locator.tag("select"), "itemSelected", { index: 1, option: null })
      yield* play.pressKey("escape")
      expect(play.root.model()).toEqual([Sent.Picked({ value: "easier" }), Sent.Toggled({ open: false })])
    }).pipe(Effect.scoped, headless)
  )
})

describe("fields", () => {
  it.effect("send what's typed", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Tui.TextField(h, { key: "goal", label: "Your goal", value: "", onUpdate: (value) => Sent.Typed({ value }) })
      )
      yield* play.click(Locator.tag("input"))
      yield* play.type("Meno")
      expect(play.root.model()).toContainEqual(Sent.Typed({ value: "M" }))
    }).pipe(Effect.scoped, headless)
  )
})

describe("what opens over the page", () => {
  it.effect("starts on the way out, and Escape takes it", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Tui.Dialog(
          h,
          {
            key: "delete",
            open: true,
            title: "Delete this course?",
            cancel: { label: "Keep it", onPress: Sent.Closed() },
            onClose: Sent.Closed()
          },
          Tui.Text(h).children("Your 3 skills go with it."),
          [Tui.Pressable(h, { label: "Delete", emphasis: "danger", onPress: Sent.Pressed() })]
        )
      )
      yield* play.expect(named("Keep it")).toBeFocused()
      yield* play.pressKey("escape")
      expect(play.root.model()).toEqual([Sent.Closed()])
    }).pipe(Effect.scoped, headless)
  )

  it.effect("stays open while it's working", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Tui.Dialog(
          h,
          { key: "delete", open: true, locked: true, title: "Delete this course?", onClose: Sent.Closed() },
          Tui.Text(h).children("Deleting"),
          []
        )
      )
      expect(yield* Effect.exit(play.pressKey("escape"))).toMatchObject({ _tag: "Failure" })
      expect(play.root.model()).toEqual([])
    }).pipe(Effect.scoped, headless)
  )
})

describe("bars and lines of text", () => {
  it("never draw something as nothing, nor nearly done as done", () => {
    const bar = (value: number) => Tui.meterBar({ label: "Recall", value, max: 100, words: `${value}%` })
    expect(bar(0)).toBe("░░░░░░░░░░")
    expect(bar(1)).toBe("▓░░░░░░░░░")
    expect(bar(50)).toBe("▓▓▓▓▓░░░░░")
    expect(bar(99)).toBe("▓▓▓▓▓▓▓▓▓░")
    expect(bar(100)).toBe("▓▓▓▓▓▓▓▓▓▓")
  })

  it("draw a curve in braille, with its target as a dashed line", () => {
    const lines = Tui.linePlotLines(
      {
        label: "Recall",
        points: Array.from({ length: 12 }, (_, x) => ({ x, y: Math.exp(-x / 8) })),
        x: { from: 0, to: 11 },
        y: { from: 0, to: 1 },
        target: { at: 0.5, label: "Goal" }
      },
      { columns: 40, rows: 8 }
    )
    const text = Tui.plainPlot(lines)
    expect(text).toMatch(/[\u2801-\u28ff]/)
    expect(text).toContain("Goal")
    for (const line of text.split("\n")) expect(line.length).toBeLessThanOrEqual(40)
  })

  it("draw bars in eighths", () => {
    expect(Tui.sparkline([{ value: 1 }, { value: 4 }, { value: 8 }])).toBe("▁▄█")
  })
})

const skills = {
  label: "Skills",
  nodes: ["recall", "virtue", "answer"],
  edges: [
    { from: "recall", to: "answer", words: "Recall leads to the answer" },
    { from: "virtue", to: "answer", words: "Virtue leads to the answer" }
  ]
}

describe("a graph of text", () => {
  it("puts what's needed first above what it leads to, joined by box-drawing lines", () => {
    const drawn = Tui.graphText(skills, (node) => node, 60)
    const lines = drawn.split("\n")
    const row = (word: string) => lines.findIndex((line) => line.includes(word))
    expect(row("recall")).toBe(row("virtue"))
    expect(row("answer")).toBeGreaterThan(row("recall"))
    expect(drawn).toMatch(/[┌╭].*[┐╮]/)
    expect(drawn).toContain("▼")
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(60)
  })

  it.effect("draws each thing once on the screen", () =>
    Effect.gen(function* () {
      const play = yield* show((h) => Tui.Graph(h, skills, (node) => Tui.Node(h, { label: node })))
      for (const node of skills.nodes) expect(play.root.all(named(node))).toHaveLength(1)
    }).pipe(Effect.scoped, headless)
  )
})

describe("code in a terminal", () => {
  it.effect("keeps its numbers, and puts a signal's glyph in the gutter", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Tui.Code(h, "recall.ts").children(
          Tui.CodeLine(h, { number: 9 })
            .key("9")
            .children(Tui.Token(h, "keyword", "const"), " half = 0.5"),
          Tui.CodeLine(h, { number: 10, signal: { state: "conflict" } })
            .key("10")
            .children(Tui.Token(h, "plain", "return half"))
        )
      )
      const text = play.root.text()
      expect(text).toContain("const half = 0.5")
      expect(text).toContain("✕")
      expect(text).toMatch(/9.*10/s)
    }).pipe(Effect.scoped, headless)
  )
})

describe("the keyboard", () => {
  it.effect("is heard by the newest thing first, and by nothing older once it's taken", () =>
    Effect.sync(() => {
      const heard: Array<string> = []
      const listeners = new Map<string, (payload: { defaultPrevented: boolean }, prevent: () => void) => void>()
      const events = Tui.newestFirst({
        // SAFETY: the test's own source of events, which calls each listener with the payload made below.
        listen: ((event: string, listener: never) => {
          listeners.set(event, listener)
          return () => void listeners.delete(event)
        }) as never
      })
      const hear = (name: string, take: boolean) =>
        events.listen("keypress", (payload, prevent) => {
          if (payload.defaultPrevented) return
          heard.push(name)
          if (take) prevent()
        })
      hear("page", false)
      const close = hear("menu", true)
      const press = () => listeners.get("keypress")?.({ defaultPrevented: false }, () => undefined)
      press()
      close()
      press()
      expect(heard).toEqual(["menu", "page"])
    })
  )
})

describe("Decision 14", () => {
  it.effect("keeps every primitive free of characters between values", () =>
    Effect.gen(function* () {
      const play = yield* show((h) => [
        Tui.Heading(h, 1).key("heading").children("Meno"),
        Tui.Facts(h, { layout: "columns" }, [
          { label: "Skills", value: "12" },
          { label: "Sources", value: "3" }
        ]),
        Tui.Facts(h, { layout: "rows" }, [
          { label: "Made by", value: "Claude" },
          { label: "Made", value: Tui.Time(h, { at, now: at }) }
        ]),
        Tui.Meter(h, { label: "Level", value: 2, max: 5, steps: true, words: "Can use it" }),
        Tui.StepList(h, {
          label: "Making the course",
          steps: [
            { label: "Read the source", state: "done" },
            { label: "Find the skills", state: "failed", detail: "The source has no text.", onRetry: Sent.Pressed() }
          ]
        }),
        Tui.Notice(h, { text: "You're offline.", detail: "Changes wait until you're back." }),
        Tui.Band(h, { text: "Claude Code is teaching this now.", onClose: Sent.Closed() }),
        Tui.Command(h, {
          label: "The command",
          command: "claude mcp add tutor",
          copied: false,
          onCopy: Sent.Pressed()
        }),
        Tui.Toast(h, {
          toast: { id: "1", text: "Check removed", detail: "It no longer counts.", onUndo: Sent.Pressed() },
          onClose: Sent.Closed()
        }),
        Tui.Kbd(h, "Esc"),
        Tui.Join(h, 3),
        Tui.Track(h, { axis: "vertical", label: "Events" }).children(
          Tui.Point(h, { axis: "vertical" }).children(Tui.Text(h).children("402 BCE"))
        )
      ])
      const lines = linesOf(play.root.container)
      expect(lines.length).toBeGreaterThan(20)
      for (const line of lines) {
        expect(line).not.toMatch(separator)
        expect(line.trim()).not.toMatch(/^(·|•|\||\/|—|–|-)$/)
      }
    }).pipe(Effect.scoped, headless)
  )
})
