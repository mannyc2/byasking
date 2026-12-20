import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Agent } from "@tutor/domain"
import { Effect, Layer, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import {
  connectAgent,
  type ConnectAgentOptions,
  connectIntro,
  connectText,
  type ConnectWay,
  wayChoices
} from "../src/logic.ts"
import * as native from "../src/native.ts"
import * as web from "../src/web.ts"

const address = "https://tutor.example.com/mcp"
const Sent = UiSchema.TaggedEnum({
  Picked: { way: Schema.String },
  Copied: {},
  Closed: {},
  Opened: {}
})
type Sent = typeof Sent.Type

const options = (o: Partial<ConnectAgentOptions<Sent>> = {}): ConnectAgentOptions<Sent> => ({
  key: "connect",
  open: true,
  way: "claude_code",
  address,
  copied: false,
  next: { words: "Ask it to teach you a course.", action: { label: "Open your courses", onPress: Sent.Opened() } },
  onPick: (way: ConnectWay) => Sent.Picked({ way }),
  onCopy: Sent.Copied(),
  onClose: Sent.Closed(),
  ...o
})

describe("what to copy", () => {
  it("is a command for Claude Code, and the bare address for the rest", () => {
    expect(connectText({ address, way: "claude_code" })).toBe(`claude mcp add --transport http tutor ${address}`)
    expect([connectText({ address, way: "claude_ai" }), connectText({ address, way: "other" })]).toEqual([
      address,
      address
    ])
  })

  it("offers each way in once", () => {
    expect(wayChoices).toEqual([
      { value: "claude_code", label: "Claude Code" },
      { value: "claude_ai", label: "Claude" },
      { value: "other", label: "Another" }
    ])
  })
})

describe("connectAgent", () => {
  it("while waiting: says how, with Close first and nothing else to press", () => {
    const waiting = connectAgent(options())
    expect(waiting.dialog).toMatchObject({
      title: "Connect an agent",
      description: connectIntro,
      cancel: { label: "Close", onPress: Sent.Closed() }
    })
    expect(waiting.actions).toEqual([])
    expect(waiting.arrived).toBe("")
    expect(waiting.command).toMatchObject({ label: "Add the tutor to Claude Code", copied: false })
    expect(connectAgent(options({ way: "other" })).command.label).toBe("The tutor's address")
    expect(connectAgent(options({ way: "claude_ai" })).how).toContain("custom connector")
  })

  it("once an agent has come: names it, says what's next, and offers it", () => {
    const connected = connectAgent(options({ agent: "claude_code" }))
    expect(connected.dialog).toMatchObject({
      title: "Claude Code is connected",
      description: "Ask it to teach you a course."
    })
    expect(connected.actions).toEqual([{ label: "Open your courses", onPress: Sent.Opened() }])
    expect(connected.arrived).toBe("Claude Code is connected. Ask it to teach you a course.")
  })

  it("names every agent that can come", () => {
    const titles = Agent.literals.map((agent) => connectAgent(options({ agent })).dialog.title)
    expect(titles).toEqual([
      "Claude Code is connected",
      "Claude is connected",
      "Cursor is connected",
      "ChatGPT is connected",
      "The web tutor is connected",
      "The hosted tutor is connected",
      "Your agent is connected"
    ])
  })
})

const Props = Schema.Struct({ agent: Schema.optional(Agent) })
const page = { name: "Page", props: Props, model: Schema.Array(Sent), message: Sent }

describe("ConnectAgent on the web", () => {
  const WebPage = Html.component(page).make({
    init: () => [],
    update: ($, message) => [...$.model, message],
    view: (h) => h.div.children(web.ConnectAgent(h, options(h.props)))
  })
  const live = Locator.make("a live region", (root) =>
    Locator.elements(root).filter((node) => node.attrs?.["aria-live"] === "polite")
  )
  // Copy has a live region of its own, inside the command.
  const said = Locator.and(live, Locator.not(live.pipe(Locator.inside(Locator.className("p-command")))))

  it.effect("keeps one place to announce, and fills it when an agent comes", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(WebPage, {})
      yield* play.expect(HtmlLocator.role("button", { name: "Close" })).toHaveAttributes({ autofocus: "" })
      yield* play.expect(said).toHaveText("")
      yield* play.click(HtmlLocator.role("button", { name: "Copy" }))
      expect(play.root.model()).toEqual([Sent.Copied()])

      play.root.setProps({ agent: "claude_code" })
      yield* play.expect(said).toHaveText("Claude Code is connected. Ask it to teach you a course.")
      yield* play.expect(HtmlLocator.role("button", { name: "Copy" })).toHaveCount(0)
      yield* play.expect(HtmlLocator.role("dialog", { name: "Claude Code is connected" })).toExist()
      yield* play.click(HtmlLocator.role("button", { name: "Open your courses" }))
      expect(play.root.model()).toEqual([Sent.Copied(), Sent.Opened()])
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )
})

describe("ConnectAgent on iOS", () => {
  const IosPage = Native.component(page).make({
    init: () => [],
    update: ($, message) => [...$.model, message],
    view: (h) => h.view.children(native.ConnectAgent(h, options(h.props)))
  })

  it.effect("has VoiceOver say who came and what's next", () =>
    Effect.gen(function* () {
      const device = yield* TestDevice.TestDevice
      const play = yield* Play.make(IosPage, {})
      yield* play.expect(Locator.text("Waiting for an agent to connect")).toExist()
      expect(device.log()).toEqual([])

      play.root.setProps({ agent: "claude_ai" })
      yield* play.expect(Locator.text("Claude is connected")).toExist()
      yield* play.expect(Locator.text("Waiting for an agent to connect")).toHaveCount(0)
      expect(device.log()).toEqual([
        { _tag: "Announce", announcement: "Claude is connected. Ask it to teach you a course." }
      ])
    }).pipe(Effect.scoped, Effect.provide(Layer.merge(TestHost.layer(), TestDevice.layer("ios"))))
  )
})
