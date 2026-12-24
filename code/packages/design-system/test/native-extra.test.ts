import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import type { TestHost } from "effect/ui/testing"
import { stepTime, TimeField } from "../src/native/entryExtra.ts"
import { dark, light } from "../src/tokens.ts"
import { Sent, itOnPhone, named, onPhone, viewNamed } from "./support/hosts.ts"

/** Every view under `node`, itself first. */
const within = (node: TestHost.TestNode): ReadonlyArray<TestHost.TestElement> =>
  node._tag === "Text" ? [] : [node, ...node.children.flatMap(within)]

/** A colour iOS draws from the theme: the token's light and dark values as one pair. */
const pair = (role: keyof typeof light.neutral) =>
  expect.objectContaining({ dynamic: { light: light.neutral[role], dark: dark.neutral[role] } })

describe("TimeField on iOS", () => {
  const time = (value: string | null, disabled = false) =>
    onPhone((h) =>
      TimeField(h, { key: "nudge", label: "Nudge time", value, disabled, onCommit: (t) => Sent.Timed({ time: t }) })
    )

  it("turns its wheels round the clock", () => {
    expect(stepTime("23:00", "hour", 1)).toBe("00:00")
    expect(stepTime("00:30", "hour", -1)).toBe("23:30")
    expect(stepTime("08:07", "minute", 1)).toBe("08:10")
    expect(stepTime("08:07", "minute", -1)).toBe("08:05")
    expect(stepTime("08:55", "minute", 1)).toBe("08:00")
    expect(stepTime(null, "hour", 1)).toBe("10:00")
  })

  itOnPhone("adjusts hours and minutes with VoiceOver and the buttons", function* () {
    const play = yield* time("08:30")
    const hour = viewNamed(play, "Nudge time, hour")
    expect(hour.props).toMatchObject({
      role: "slider",
      accessible: true,
      accessibilityValue: { text: "08" },
      accessibilityActions: [{ name: "increment" }, { name: "decrement" }]
    })
    yield* play.fire(named("Nudge time, hour"), "accessibilityAction", { actionName: "increment" })
    yield* play.fire(named("Nudge time, minute"), "accessibilityAction", { actionName: "decrement" })
    yield* play.fire(named("Nudge time, minute"), "accessibilityAction", { actionName: "magicTap" })
    yield* play.expectIgnored()
    yield* play.fire(named("Clear"), "press", { x: 0, y: 0 })
    expect(play.root.model()).toEqual([
      Sent.Timed({ time: "09:30" }),
      Sent.Timed({ time: "08:25" }),
      Sent.Timed({ time: null })
    ])
    // The − and + are for fingers: VoiceOver adjusts the value instead.
    const hidden = within(play.root.get(named("Nudge time, hour")).parent!).filter(
      (node) => node.props["accessibilityElementsHidden"] === true
    )
    expect(hidden).toHaveLength(2)
  })

  itOnPhone("offers to set a cleared time, and does nothing while disabled", function* () {
    const play = yield* time(null)
    yield* play.fire(named("Set nudge time"), "press", { x: 0, y: 0 })
    expect(play.root.model()).toEqual([Sent.Timed({ time: "09:00" })])
    const off = yield* time("07:00", true)
    yield* off.fire(named("Nudge time, hour"), "accessibilityAction", { actionName: "increment" })
    yield* off.expectIgnored()
    expect(off.root.model()).toEqual([])
    expect(viewNamed(off, "Nudge time, hour").props["accessibilityState"]).toEqual({ disabled: true })
  })

  for (const scheme of ["light", "dark"] as const) {
    itOnPhone(`draws with the theme's token pairs while iOS is ${scheme}`, function* () {
      const device = yield* TestDevice.TestDevice
      device.setColorScheme(scheme)
      const play = yield* time("08:00")
      // It never asks which theme is on: each colour is the pair iOS resolves as it draws.
      expect(viewNamed(play, "Nudge time, hour").parent?.props).toMatchObject({ borderColor: pair("lineStrong") })
      expect(device.log().filter((entry) => entry._tag === "SetColorScheme")).toEqual([])
    })
  }
})
