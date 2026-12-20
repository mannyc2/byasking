import { OpenTui } from "@effect/ui-opentui"
import { OpenTuiPlay } from "@effect/ui-opentui/testing"
import { describe, expect, it } from "@effect/vitest"
import { FollowLink } from "@tutor/design-system/tui"
import { DateTime, Effect, Layer, Redacted, Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Locator, TestHost } from "effect/ui/testing"
import type * as account from "../src/account.logic.ts"
import * as Account from "../src/account.tui.ts"
import type * as corpus from "../src/corpus.logic.ts"
import * as Corpus from "../src/corpus.tui.ts"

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

const headless = Effect.provide(
  Layer.merge(
    TestHost.layer(),
    FollowLink.toLayer(() => Effect.void)
  )
)
const now = DateTime.makeZonedUnsafe("2026-12-19T10:20:00Z", { timeZone: "Europe/Athens" })

describe("DeviceCode in a terminal", () => {
  const device = (state: account.DeviceCodeState): account.DeviceCodeOptions<Said> => ({
    side: "show",
    key: "device",
    state,
    code: "WDJB-MJHT",
    address: "https://tutor.example/device",
    copied: false,
    onCopy: say("copied"),
    onRestart: say("restarted")
  })

  it.effect("shows where to go and the code, and starts over once it has run out", () =>
    Effect.gen(function* () {
      const waiting = yield* show((h) => Account.DeviceCode(h, device({ _tag: "Waiting" })))
      expect(waiting.root.text()).toContain("https://tutor.example/device")
      expect(waiting.root.all(Locator.text("WDJB-MJHT", { exact: true })).length).toBeGreaterThan(0)
      const expired = yield* show((h) => Account.DeviceCode(h, device({ _tag: "Expired" })))
      expect(expired.root.text()).not.toContain("WDJB-MJHT")
      yield* expired.click("Get a new code")
      expect(expired.root.model()).toEqual(["restarted"])
    }).pipe(Effect.scoped, headless)
  )
})

describe("Tokens in a terminal", () => {
  it.effect("shows a new token once, and says so", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Account.Tokens(h, {
          key: "tokens",
          now,
          state: { _tag: "ShownOnce", secret: Redacted.make("stp_example") },
          name: "laptop",
          scope: "read",
          copied: false,
          tokens: [],
          confirming: null,
          onName: say,
          onScope: say,
          onCreate: say("create"),
          onCopy: say("copy"),
          onDismiss: say("dismiss"),
          onRevoke: say,
          onConfirm: say("confirm"),
          onCancel: say("cancel")
        })
      )
      expect(play.root.text()).toContain("stp_example")
      yield* play.click("Copy")
      expect(play.root.model()).toEqual(["copy"])
    }).pipe(Effect.scoped, headless)
  )
})

const units = [
  { ref: "80d", text: "And how will you inquire into a thing when you do not know what it is?" },
  { ref: "80e", text: "You argue that a man cannot inquire about what he knows." }
]

describe("Passage in a terminal", () => {
  const passage = (o: Partial<corpus.PassageOptions<Said>> = {}) =>
    show((h) => Corpus.Passage(h, { key: "meno", source: "Plato's Meno", units, ...o }))

  it.effect("picks a unit, and starts the keyboard on the one asked for", () =>
    Effect.gen(function* () {
      const play = yield* passage({ onPress: (ref) => say(`pressed ${ref}`), at: "80e" })
      yield* play.pressKey("return")
      yield* play.click("And how will you inquire")
      expect(play.root.model()).toEqual(["pressed 80e", "pressed 80d"])
    }).pipe(Effect.scoped, headless)
  )

  it.effect("marks a phrase with its link's number", () =>
    Effect.gen(function* () {
      const play = yield* passage({ phrases: [{ ref: "80d", words: "do not know", signal: { link: "link1" } }] })
      expect(play.root.text()).toContain("when you ① do not know what it is?")
    }).pipe(Effect.scoped, headless)
  )
})

describe("Reader in a terminal", () => {
  it.effect("jumps to a reference with Enter", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Corpus.Reader(h, {
          key: "reader",
          layout: "full",
          state: { _tag: "AtReference", ref: "80d" },
          title: "Plato's Meno",
          // Two pages, so there are contents to choose from.
          text: { units: [...units, { ref: "81a", text: "Do you think that a good argument?" }] },
          hrefOf: (ref) => `?at=${ref}`,
          contents: { open: false, onToggle: (open) => say(`contents ${open}`) },
          jump: { value: "80e", onUpdate: say, onSubmit: say("jumped") }
        })
      )
      yield* play.click(Locator.tag("input"))
      yield* play.fire(Locator.tag("input"), "enter", { value: "80e" })
      yield* play.click("Contents")
      expect(play.root.model()).toEqual(["jumped", "contents true"])
    }).pipe(Effect.scoped, headless)
  )
})

describe("CourseBrowser in a terminal", () => {
  it.effect("searches as it's typed, and says how many it found", () =>
    Effect.gen(function* () {
      const play = yield* show((h) =>
        Corpus.CourseBrowser(h, {
          key: "courses",
          state: "ready",
          query: "",
          count: 1,
          courses: [
            {
              key: "meno",
              title: "Plato's Meno",
              description: "How anyone can look for what they don't know.",
              href: "/catalogue/meno",
              skills: 12,
              sources: 3,
              visibility: "public"
            }
          ],
          onQuery: say,
          start: { label: "Start from nothing", onPress: say("start") }
        })
      )
      expect(play.root.text()).toContain("Plato's Meno")
      yield* play.click(Locator.tag("input"))
      yield* play.type("m")
      expect(play.root.model()).toEqual(["m"])
    }).pipe(Effect.scoped, headless)
  )
})
