import { describe, expect } from "@effect/vitest"
import { Redacted } from "effect"
import { Locator } from "effect/ui/testing"
import type * as account from "../src/account.logic.ts"
import * as Account from "../src/account.tui.ts"
import type * as corpus from "../src/corpus.logic.ts"
import * as Corpus from "../src/corpus.tui.ts"
import { type Sent, inTerminal, itInTerminal, send } from "./support/hosts.ts"
import { now } from "./support/lesson.ts"

describe("DeviceCode in a terminal", () => {
  const device = (state: account.DeviceCodeState): account.DeviceCodeOptions<Sent> => ({
    side: "show",
    key: "device",
    state,
    code: "WDJB-MJHT",
    address: "https://tutor.example/device",
    copied: false,
    onCopy: send("copied"),
    onRestart: send("restarted")
  })

  itInTerminal("shows where to go and the code, and starts over once it has run out", function* () {
    const waiting = yield* inTerminal((h) => Account.DeviceCode(h, device({ _tag: "Waiting" })))
    expect(waiting.root.text()).toContain("https://tutor.example/device")
    expect(waiting.root.all(Locator.text("WDJB-MJHT", { exact: true })).length).toBeGreaterThan(0)
    const expired = yield* inTerminal((h) => Account.DeviceCode(h, device({ _tag: "Expired" })))
    expect(expired.root.text()).not.toContain("WDJB-MJHT")
    yield* expired.click("Get a new code")
    expect(expired.root.model()).toEqual(["restarted"])
  })
})

describe("Tokens in a terminal", () => {
  itInTerminal("shows a new token once, and says so", function* () {
    const play = yield* inTerminal((h) =>
      Account.Tokens(h, {
        key: "tokens",
        now,
        state: { _tag: "ShownOnce", secret: Redacted.make("stp_example") },
        name: "laptop",
        scope: "read",
        copied: false,
        tokens: [],
        confirming: null,
        onName: send,
        onScope: send,
        onCreate: send("create"),
        onCopy: send("copy"),
        onDismiss: send("dismiss"),
        onRevoke: send,
        onConfirm: send("confirm"),
        onCancel: send("cancel")
      })
    )
    expect(play.root.text()).toContain("stp_example")
    yield* play.click("Copy")
    expect(play.root.model()).toEqual(["copy"])
  })
})

const units = [
  { ref: "80d", text: "And how will you inquire into a thing when you do not know what it is?" },
  { ref: "80e", text: "You argue that a man cannot inquire about what he knows." }
]

describe("Passage in a terminal", () => {
  const passage = (o: Partial<corpus.PassageOptions<Sent>> = {}) =>
    inTerminal((h) => Corpus.Passage(h, { key: "meno", source: "Plato's Meno", units, ...o }))

  itInTerminal("picks a unit, and starts the keyboard on the one asked for", function* () {
    const play = yield* passage({ onPress: (ref) => send(`pressed ${ref}`), at: "80e" })
    yield* play.pressKey("return")
    yield* play.click("And how will you inquire")
    expect(play.root.model()).toEqual(["pressed 80e", "pressed 80d"])
  })

  itInTerminal("marks a phrase with its link's number", function* () {
    const play = yield* passage({ phrases: [{ ref: "80d", words: "do not know", signal: { link: "link1" } }] })
    expect(play.root.text()).toContain("when you ① do not know what it is?")
  })
})

describe("Reader in a terminal", () => {
  itInTerminal("jumps to a reference with Enter", function* () {
    const play = yield* inTerminal((h) =>
      Corpus.Reader(h, {
        key: "reader",
        layout: "full",
        state: { _tag: "AtReference", ref: "80d" },
        title: "Plato's Meno",
        // Two pages, so there are contents to choose from.
        text: { units: [...units, { ref: "81a", text: "Do you think that a good argument?" }] },
        hrefOf: (ref) => `?at=${ref}`,
        contents: { open: false, onToggle: (open) => send(`contents ${open}`) },
        jump: { value: "80e", onUpdate: send, onSubmit: send("jumped") }
      })
    )
    yield* play.click(Locator.tag("input"))
    yield* play.fire(Locator.tag("input"), "enter", { value: "80e" })
    yield* play.click("Contents")
    expect(play.root.model()).toEqual(["jumped", "contents true"])
  })
})

describe("CourseBrowser in a terminal", () => {
  itInTerminal("searches as it's typed, and says how many it found", function* () {
    const play = yield* inTerminal((h) =>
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
        onQuery: send,
        start: { label: "Start from nothing", onPress: send("start") }
      })
    )
    expect(play.root.text()).toContain("Plato's Meno")
    yield* play.click(Locator.tag("input"))
    yield* play.type("m")
    expect(play.root.model()).toEqual(["m"])
  })
})
