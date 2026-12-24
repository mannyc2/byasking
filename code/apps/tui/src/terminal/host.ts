/**
 * The app's OpenTUI host. It's OpenTUI's own, with three things a browser
 * gives its pages and a terminal doesn't: colours named by their role, boxes
 * that open over the page, and a keyboard that moves between what can be
 * pressed.
 */
import { FOCUS_FILL, ink, OVERLAY, paint, type Paint, type Palette } from "@tutor/design-system/tui"
import { themes } from "@tutor/design-system/tokens"
import * as OT from "@opentui/core"
import type { Renderer } from "effect/ui"
import { keyboard } from "./keyboard.ts"

type Node = OT.BaseRenderable
type Host = Renderer.Host<Node>

export interface TerminalHost {
  readonly host: Host
  /** Draws everything again in another palette. */
  readonly repaint: (palette: Palette) => void
  readonly stop: () => void
}

/** A box lifted over the page: what stands for it in the page, and what it's centred in. */
interface Lifted {
  readonly card: OT.BoxRenderable
  readonly scrim: OT.BoxRenderable
}

const OVERLAY_LEVEL = 100

const colorOf = ({ hex, index }: Paint): string | OT.RGBA => (index === undefined ? hex : OT.RGBA.fromIndex(index, hex))

const childrenOf = (node: OT.BaseRenderable): ReadonlyArray<OT.BaseRenderable> =>
  node instanceof OT.TextRenderable ? node.getTextChildren() : node.getChildren()

export const terminalHost = (renderer: OT.CliRenderer, base: Host, first: Palette): TerminalHost => {
  const state = { palette: first }
  const roles = new WeakMap<object, Map<string, unknown>>()
  const lifted = new Map<Node, Lifted>()
  const anchors = new WeakMap<object, OT.BoxRenderable>()

  const real = (node: Node): Node => lifted.get(node)?.card ?? node
  const scrimColor = () =>
    state.palette.depth === "truecolor" ? themes[state.palette.name].neutral.scrim : "transparent"

  const set = (node: Node, name: string, value: unknown) => {
    const found = paint(state.palette, value)
    base.setProp(node, name, found === undefined ? value : colorOf(found))
  }

  /** A quiet bar: the default is the brightest thing on a light page. */
  const dressScroller = (box: OT.ScrollBoxRenderable) => {
    const colors = {
      foregroundColor: colorOf(state.palette.colors[ink.bar] ?? { hex: themes[state.palette.name].neutral.line }),
      backgroundColor: "transparent"
    }
    box.verticalScrollBar.trackOptions = colors
    box.horizontalScrollBar.trackOptions = colors
  }

  /** A box has one fill in OpenTUI. This gives it a second, for while it has the keyboard. */
  const fills = new WeakMap<object, { rest: unknown; focused: unknown }>()
  const fillOf = (node: Node) => {
    const known = fills.get(node)
    if (known !== undefined) return known
    const fill: { rest: unknown; focused: unknown } = { rest: "transparent", focused: undefined }
    fills.set(node, fill)
    node.on(OT.RenderableEvents.FOCUSED, () => set(node, "backgroundColor", fill.focused ?? fill.rest))
    node.on(OT.RenderableEvents.BLURRED, () => set(node, "backgroundColor", fill.rest))
    return fill
  }

  const openLayers = () => [...lifted.values()].filter(({ scrim }) => scrim.parent !== null && scrim.visible)
  const keys = keyboard(renderer, () => openLayers().at(-1)?.scrim ?? renderer.root)

  const boxOf = (tag: string, props: Readonly<Record<string, unknown>>) => {
    const node = base.createElement(tag, props)
    if (node instanceof OT.BoxRenderable) return node
    // Only boxes open over the page: the design system gives `OVERLAY` to nothing else.
    throw new TypeError(`A <${tag}> can't open over the page.`)
  }

  /** The page keeps an empty box where the overlay was written, so the order of what's around it holds. */
  const lift = (tag: string, props: Readonly<Record<string, unknown>>): OT.BoxRenderable => {
    const anchor = boxOf("box", {})
    anchor.position = "absolute"
    const card = boxOf(tag, props)
    const side = props[OVERLAY] === "side"
    const scrim = Object.assign(boxOf("box", {}), {
      position: "absolute",
      left: 0,
      top: 0,
      width: "100%",
      height: "100%",
      zIndex: OVERLAY_LEVEL,
      alignItems: side ? "flex-end" : "center",
      justifyContent: "center",
      backgroundColor: side ? "transparent" : scrimColor()
    })
    card.maxHeight = side ? "100%" : "90%"
    if (side) card.height = "100%"
    scrim.add(card)
    lifted.set(anchor, { card, scrim })
    anchors.set(card, anchor)
    anchor.on(OT.RenderableEvents.DESTROYED, () => {
      lifted.delete(anchor)
      if (!scrim.isDestroyed) scrim.destroyRecursively()
    })
    return anchor
  }

  const create: Host["createElement"] = (tag, props, parent) => {
    if (props[OVERLAY] !== undefined) return lift(tag, props)
    const node = base.createElement(tag, props, parent)
    if (props[FOCUS_FILL] !== undefined) fillOf(node).rest = props["backgroundColor"] ?? "transparent"
    if (node instanceof OT.ScrollBoxRenderable) dressScroller(node)
    return node
  }

  const host: Host = {
    ...base,
    // OpenTUI gives the keyboard back to a `focused` element each time it's drawn, which takes it from whatever the
    // learner moved on to. Here, as on a page, it's only where the keyboard starts.
    controlled: new Set([...base.controlled].filter((name) => name !== "focused")),
    createElement: create,
    setAttr: (node, name, value, previous) => base.setAttr(real(node), name, value, previous),
    setProp: (node, name, value) => {
      if (name === OVERLAY) return
      const target = real(node)
      if (name === FOCUS_FILL) {
        fillOf(target).focused = value
        return
      }
      const fill = name === "backgroundColor" ? fills.get(target) : undefined
      if (fill !== undefined) fill.rest = value
      const known = roles.get(target)
      if (typeof value === "string" && value.startsWith("@")) {
        if (known === undefined) roles.set(target, new Map([[name, value]]))
        else known.set(name, value)
      } else known?.delete(name)
      set(target, name, value)
    },
    setEvents: (node, handlers, dispatch, options) => base.setEvents(real(node), handlers, dispatch, options),
    insertBefore: (parent, node, ref) => {
      base.insertBefore(real(parent), node, ref)
      const over = lifted.get(node)
      if (over !== undefined) renderer.root.add(over.scrim)
    },
    remove: (node) => {
      const over = lifted.get(node)
      if (over !== undefined && over.scrim.parent !== null) renderer.root.remove(over.scrim)
      base.remove(node)
    },
    parentOf: (node) => {
      const parent = base.parentOf(node)
      return parent === undefined ? undefined : (anchors.get(parent) ?? parent)
    },
    visible: (node) => base.visible?.(real(node)) ?? true,
    commit: () => {
      // An overlay of a screen that's covered by another is covered with it.
      for (const [anchor, { scrim }] of lifted) scrim.visible = base.visible?.(anchor) ?? true
      base.commit?.()
      keys.settle()
    }
  }

  const repaint = (palette: Palette) => {
    state.palette = palette
    const visit = (node: OT.BaseRenderable) => {
      for (const [name, value] of roles.get(node) ?? []) set(node, name, value)
      if (node instanceof OT.ScrollBoxRenderable) dressScroller(node)
      for (const child of childrenOf(node)) visit(child)
    }
    renderer.setBackgroundColor(colorOf(palette.colors["@ground"] ?? { hex: themes[palette.name].neutral.ground }))
    visit(renderer.root)
    for (const { scrim } of lifted.values()) {
      if (scrim.alignItems !== "flex-end") scrim.backgroundColor = scrimColor()
    }
    renderer.requestRender()
  }

  repaint(first)
  return { host, repaint, stop: keys.stop }
}
