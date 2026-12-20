/** Gives OpenTUI's renderer the default keys in `focus.ts`, and puts the keyboard back when what had it goes away. */
import * as OT from "@opentui/core"
import { type DefaultAction, defaultAction, type Holder, nextStop, tabStops } from "./focus.ts"

export interface Keyboard {
  /** Once the screen changed: gives the keyboard back if what had it is gone. */
  readonly settle: () => void
  readonly stop: () => void
}

/** How many places to remember having been, newest last. */
const TRAIL = 16

const holderOf = (node: OT.Renderable | null): Holder => {
  if (node === null) return "nothing"
  if (node instanceof OT.InputRenderable) return "line"
  if (node instanceof OT.TextareaRenderable) return "text"
  return node instanceof OT.SelectRenderable ? "list" : "press"
}

const scrollersOf = (node: OT.Renderable | null): ReadonlyArray<OT.ScrollBoxRenderable> => {
  const out: Array<OT.ScrollBoxRenderable> = []
  for (let at = node?.parent ?? null; at !== null; at = at.parent)
    if (at instanceof OT.ScrollBoxRenderable) out.push(at)
  return out
}

/** The first scrolling box that's in view. */
const scrollerIn = (node: OT.Renderable): OT.ScrollBoxRenderable | undefined => {
  if (!node.visible) return undefined
  if (node instanceof OT.ScrollBoxRenderable) return node
  for (const child of node.getChildren()) {
    const found = child instanceof OT.Renderable ? scrollerIn(child) : undefined
    if (found !== undefined) return found
  }
  return undefined
}

const isScroller = (node: unknown) => node instanceof OT.ScrollBoxRenderable

/** `layer` is where the keyboard may go: the screen, or the overlay opened last. */
export const keyboard = (renderer: OT.CliRenderer, layer: () => OT.Renderable): Keyboard => {
  const trail: Array<OT.Renderable> = []
  const focused = () => renderer.currentFocusedRenderable
  const stops = () => tabStops<OT.Renderable>(layer(), isScroller)

  const move = (step: 1 | -1) => {
    nextStop(stops(), focused() ?? undefined, step)?.focus()
  }
  const scroller = () => scrollersOf(focused())[0] ?? scrollerIn(layer())
  const run: Readonly<Record<DefaultAction, () => void>> = {
    next: () => move(1),
    previous: () => move(-1),
    pageDown: () => scroller()?.scrollBy(0.8, "viewport"),
    pageUp: () => scroller()?.scrollBy(-0.8, "viewport"),
    top: () => scroller()?.scrollTo(0),
    end: () => scroller()?.scrollTo(Number.POSITIVE_INFINITY),
    leaveField: () => {
      trail.length = 0
      focused()?.blur()
    }
  }

  const onKey = (key: OT.KeyEvent) => {
    const act = () => {
      if (key.defaultPrevented || renderer.isDestroyed) return
      const action = defaultAction(key, holderOf(focused()))
      if (action !== undefined) run[action]()
    }
    // A text field would type a Tab, so that one can't wait for it.
    if (key.name === "tab" && !key.defaultPrevented) {
      act()
      key.preventDefault()
    } else queueMicrotask(act)
  }

  const onFocus = (node: OT.Renderable | null) => {
    if (node === null) return
    trail.push(node)
    if (trail.length > TRAIL) trail.shift()
    for (const box of scrollersOf(node)) box.scrollChildIntoView(node, { inset: 1 })
  }

  renderer.keyInput.on("keypress", onKey)
  renderer.on(OT.CliRenderEvents.FOCUSED_RENDERABLE, onFocus)
  return {
    settle: () => {
      const here = focused()
      const open = stops()
      if (here !== null && !here.isDestroyed && (open.includes(here) || isScroller(here))) return
      const back = trail.findLast((node) => !node.isDestroyed && open.includes(node))
      if (back === undefined) here?.blur()
      else back.focus()
    },
    stop: () => {
      renderer.keyInput.off("keypress", onKey)
      renderer.off(OT.CliRenderEvents.FOCUSED_RENDERABLE, onFocus)
    }
  }
}
