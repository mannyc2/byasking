import { describe, expect, it } from "@effect/vitest"
import { defaultAction, type DefaultKey, type FocusNode, nextStop, tabStops } from "../src/terminal/focus.ts"

const key = (name: string, held: Partial<DefaultKey> = {}): DefaultKey => ({
  name,
  shift: false,
  ctrl: false,
  meta: false,
  ...held
})

interface Drawn extends FocusNode {
  readonly name: string
}
const drawn = (
  name: string,
  o: { focusable?: boolean; visible?: boolean } = {},
  children: Array<Drawn> = []
): Drawn => ({
  name,
  focusable: o.focusable ?? false,
  visible: o.visible ?? true,
  getChildren: () => children
})

describe("Where Tab goes", () => {
  const stop = { focusable: true }
  const screen = drawn("screen", {}, [
    drawn("covered", { visible: false }, [drawn("under", stop)]),
    drawn("page", stop, [drawn("a", stop), drawn("words"), drawn("b", stop)])
  ])

  it("stops at what can be pressed, in drawing order, and never at what's hidden", () => {
    expect(tabStops(screen).map(({ name }) => name)).toEqual(["page", "a", "b"])
    expect(tabStops(screen, (node) => node === screen.getChildren()[1]).map(({ name }) => name)).toEqual(["a", "b"])
  })

  it("wraps round, and starts at the near end", () => {
    expect(nextStop(["a", "b", "c"], "c", 1)).toBe("a")
    expect(nextStop(["a", "b", "c"], "a", -1)).toBe("c")
    expect(nextStop(["a", "b", "c"], undefined, 1)).toBe("a")
    expect(nextStop(["a", "b", "c"], undefined, -1)).toBe("c")
    expect(nextStop([], undefined, 1)).toBeUndefined()
  })
})

describe("What a key does when nothing took it", () => {
  it("moves with Tab, the arrows and vi's letters", () => {
    expect(["tab", "down", "j"].map((name) => defaultAction(key(name), "press"))).toEqual(["next", "next", "next"])
    expect(defaultAction(key("tab", { shift: true }), "line")).toBe("previous")
    expect(defaultAction(key("g", { shift: true }), "nothing")).toBe("end")
    expect(defaultAction(key("d", { ctrl: true }), "nothing")).toBe("pageDown")
  })

  it("leaves letters and sideways arrows to a field, and Escape leaves the field", () => {
    expect(["j", "k", "g", "left"].map((name) => defaultAction(key(name), "line"))).toEqual(Array(4).fill(undefined))
    expect(defaultAction(key("down"), "line")).toBe("next")
    expect(defaultAction(key("down"), "text")).toBeUndefined()
    expect(defaultAction(key("escape"), "text")).toBe("leaveField")
  })

  it("leaves a list its own arrows", () => {
    expect(defaultAction(key("down"), "list")).toBeUndefined()
    expect(defaultAction(key("pagedown"), "list")).toBe("pageDown")
  })
})
