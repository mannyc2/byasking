/**
 * Where the keyboard goes. A terminal has no Tab order of its own, so this
 * gives the app the one a browser has: every visible thing that can be
 * pressed or typed in, in the order it's drawn, and only those in the
 * overlay opened last while one is open. It reads the drawn tree, so no
 * screen keeps a list of what can be reached.
 */

/** What this needs of a drawn thing. OpenTUI's renderables have it. */
export interface FocusNode {
  readonly focusable?: boolean
  readonly visible: boolean
  readonly getChildren: () => ReadonlyArray<FocusNode>
}

/** Everything under `root` the keyboard can stop at, in drawing order. `skip` leaves out a thing but not what's in it. */
export const tabStops = <N extends FocusNode>(
  root: N,
  skip: (node: FocusNode) => boolean = () => false
): ReadonlyArray<N> => {
  const stops: Array<N> = []
  const visit = (node: N) => {
    if (!node.visible) return
    if (node.focusable === true && !skip(node)) stops.push(node)
    // SAFETY: a tree of `N` holds only `N`: the children of a renderable are renderables.
    for (const child of node.getChildren() as ReadonlyArray<N>) visit(child)
  }
  visit(root)
  return stops
}

/** The stop after, or before, the one that has the keyboard. It wraps round, and starts at the near end. */
export const nextStop = <N>(stops: ReadonlyArray<N>, at: N | undefined, step: 1 | -1): N | undefined => {
  const index = at === undefined ? -1 : stops.indexOf(at)
  if (index === -1) return step === 1 ? stops[0] : stops.at(-1)
  return stops[(index + step + stops.length) % stops.length]
}

/** What a key does when nothing on the screen took it. */
export type DefaultAction = "next" | "previous" | "pageDown" | "pageUp" | "top" | "end" | "leaveField"

export interface DefaultKey {
  readonly name: string
  readonly shift: boolean
  readonly ctrl: boolean
  readonly meta: boolean
}

/** What has the keyboard, as far as a key's meaning goes. */
export type Holder = "nothing" | "press" | "line" | "text" | "list"

const onPage: Readonly<Record<string, DefaultAction>> = {
  down: "next",
  right: "next",
  j: "next",
  up: "previous",
  left: "previous",
  k: "previous",
  home: "top",
  g: "top",
  end: "end"
}

/**
 * The browser's defaults, with vi's letters. In a field the letters type and
 * the sideways arrows move the cursor, and a list keeps its own arrows.
 */
export const defaultAction = (key: DefaultKey, holder: Holder): DefaultAction | undefined => {
  if (key.meta) return undefined
  if (key.name === "tab") return key.shift ? "previous" : "next"
  if (key.name === "pagedown") return "pageDown"
  if (key.name === "pageup") return "pageUp"
  const typing = holder === "line" || holder === "text"
  if (key.ctrl) {
    if (typing) return undefined
    return key.name === "d" ? "pageDown" : key.name === "u" ? "pageUp" : undefined
  }
  if (typing) {
    if (key.name === "escape") return "leaveField"
    // One line has nowhere up or down to go, so those arrows leave it.
    return holder === "line" && (key.name === "down" || key.name === "up") ? onPage[key.name] : undefined
  }
  if (key.name === "g" && key.shift) return "end"
  if (holder === "list" && !key.name.startsWith("page")) return undefined
  return onPage[key.name]
}
