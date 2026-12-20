/**
 * Wave 4's interaction primitives: picking a stretch of a text, moving things between places, and changing a line of
 * code in place. Each draws the real primitive on the web and on iOS. A frame is still, so the looks a hand or the
 * keyboard would make (a held item, a place it's over, the keyboard's ring) are pinned with the attributes and styles
 * the primitive gives them itself.
 */
import { boxShadow } from "@effect/ui-native/kit/Css"
import * as Ios from "@tutor/design-system/native"
import { color } from "@tutor/design-system/native/theme"
import { type DropPlace, moveItem, type SelectedSpan, type Signal } from "@tutor/design-system/options"
import { radius } from "@tutor/design-system/tokens"
import * as Web from "@tutor/design-system/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const surfaces: ["web-desktop", "web-phone", "ios"] = ["web-desktop", "web-phone", "ios"]
/**
 * Where the gallery shows a primitive whose iOS view its browser preview can't draw yet: DragArea's native view is a
 * headless kit component, which `NativeView` doesn't run, and an editable line's field asks for `spellCheck`, which
 * `nativeStyle.ts` doesn't take. Their `renderNative` is the real iOS view, ready for the preview once it can.
 */
const webSurfaces: ["web-desktop", "web-phone"] = ["web-desktop", "web-phone"]

/** A variant axis from its options, the first of them the default. */
const axis = (key: string, label: string, options: Readonly<Record<string, string>>) => ({
  key,
  label,
  options: Object.entries(options).map(([value, words]) => ({ value, label: words })),
  defaultValue: Object.keys(options)[0] ?? ""
})

/* Selectable */

interface Turn {
  readonly ref: string
  readonly who: string
  readonly says: string
  /** The words in it a signal ties to the picture, in the signal state. */
  readonly marked?: { readonly words: string; readonly signal: Signal }
}

/** Plato's Meno, 82b to 82e, in Jowett's words: a line from each section. */
const PASSAGE: ReadonlyArray<Turn> = [
  {
    ref: "82b",
    who: "Socrates",
    says: "Attend now to the questions which I ask him, and observe whether he learns of me or only remembers."
  },
  {
    ref: "82c",
    who: "Socrates",
    says: "And you know that a square figure has these four lines equal?",
    marked: { words: "four lines equal", signal: { link: "link1" } }
  },
  { ref: "82d", who: "Boy", says: "Four, Socrates.", marked: { words: "Four", signal: { link: "link2" } } },
  {
    ref: "82e",
    who: "Boy",
    says: "Clearly, Socrates, it will be double.",
    marked: { words: "double", signal: { state: "conflict" } }
  }
]
const REFS = PASSAGE.map(({ ref }) => ref)

const spans: Readonly<Record<string, SelectedSpan>> = {
  one: { startRef: "82d", endRef: "82d" },
  several: { startRef: "82c", endRef: "82e" }
}

const selectedOf = <M>(ctx: RenderContext<M>): SelectedSpan | null =>
  ctx.state === "default" || ctx.state === "focus-ring" ? null : (spans[ctx.variants["span"] ?? "several"] ?? null)

/** The words of a turn, with its marked words drawn as a mark in the signal state. */
const turnParts = (turn: Turn, signals: boolean) => {
  const at = turn.marked === undefined || !signals ? -1 : turn.says.indexOf(turn.marked.words)
  if (turn.marked === undefined || at === -1) return { before: turn.says, mark: undefined, after: "" }
  return { before: turn.says.slice(0, at), mark: turn.marked, after: turn.says.slice(at + turn.marked.words.length) }
}

/** Where the keyboard is in the focus state: the first unit, as Tab lands on it. */
const FOCUSED = "82b"

const selectOptions = <M>(ctx: RenderContext<M>) => ({
  key: `${ctx.instance}:passage`,
  label: "Passage from Meno",
  refs: REFS,
  selected: selectedOf(ctx),
  disabled: ctx.state === "disabled",
  onSelect: (span: SelectedSpan | null) => ctx.onSync({ state: span === null ? "default" : "selected" })
})

export const selectableExhibit = defineExhibit({
  id: "selectable",
  title: "Selectable",
  group: "Primitives",
  kind: "primitive",
  summary:
    "A text to pick a stretch from, a unit at a time or from one unit to another. What's picked has one 2px ink ring around all of it.",
  code: ['Selectable(h, { key, label: "Passage from Meno", refs, selected, onSelect }, (ref) => drawUnit(ref))'],
  variants: [axis("span", "Picked", { several: "Several units", one: "One unit" })],
  states: [
    { id: "default", label: "Default", description: "Nothing picked. A press picks a unit." },
    { id: "selected", label: "Selected", description: "A stretch picked: one ring around it, with no edge inside." },
    { id: "disabled", label: "Disabled", description: "What was picked stays shown, and presses do nothing." },
    { id: "focus-ring", label: "Focus ring", description: "The keyboard's place, on the first unit." },
    { id: "signal", label: "Signal", description: "Words tied to the picture keep their hues inside the ring." }
  ],
  surfaces,
  defaultViewport: "desktop",
  variantState: "selected",
  renderWeb: (h, ctx) =>
    Web.Selectable(h, selectOptions(ctx), (ref) => {
      const turn = PASSAGE.find((one) => one.ref === ref) ?? { ref, who: "", says: "" }
      const { after, before, mark } = turnParts(turn, ctx.state === "signal")
      const unit = Web.Stack(h, { gap: 1 }).children(
        Web.Text(h, { role: "label", tone: "quiet" }).children(`${turn.ref} ${turn.who}`),
        Web.Text(h, { role: "reading" }).children(before, mark && Web.Mark(h, mark.signal).children(mark.words), after)
      )
      // The ring `:focus-visible` gives the unit, pinned on its content for a still frame.
      return ctx.state === "focus-ring" && ref === FOCUSED
        ? unit.style({ outline: "2px solid var(--n-focus)", outlineOffset: "2px" })
        : unit
    }),
  renderNative: (h, ctx) =>
    Ios.Selectable(h, selectOptions(ctx), (ref) => {
      const turn = PASSAGE.find((one) => one.ref === ref) ?? { ref, who: "", says: "" }
      const { after, before, mark } = turnParts(turn, ctx.state === "signal")
      const unit = Ios.Stack(h, { gap: 1 }).children(
        Ios.Text(h, { role: "label", tone: "quiet" }).children(`${turn.ref} ${turn.who}`),
        Ios.Text(h, { role: "reading" }).children(before, mark && Ios.Mark(h, mark.signal).children(mark.words), after)
      )
      return ctx.state === "focus-ring" && ref === FOCUSED
        ? unit.style({ borderWidth: 2, borderColor: color.focus, borderRadius: radius[2] })
        : unit
    })
})

/* DragArea */

const START: ReadonlyArray<DropPlace> = [
  {
    id: "sides",
    label: "Sides to try",
    items: [
      { id: "four", label: "A side of 4" },
      { id: "three", label: "A side of 3" },
      { id: "diagonal", label: "The diagonal" }
    ]
  },
  { id: "answer", label: "The side of the double square", holds: 1, items: [] }
]
const DROPPED = moveItem(START, { item: "diagonal", to: { place: "answer", index: 0 } })

const placesOf = (state: string) => (state === "dropped" ? DROPPED : START)
const isHeld = (state: string, item: string) => (state === "dragging" || state === "over-target") && item === "diagonal"
const isOver = (state: string, place: string) => state === "over-target" && place === "answer"

const dragOptions = <M>(ctx: RenderContext<M>) => ({
  key: `${ctx.instance}:sides`,
  places: placesOf(ctx.state),
  axis: ctx.variants["axis"] === "horizontal" ? ("horizontal" as const) : ("vertical" as const),
  onMove: () => ctx.onSync({ state: "dropped" })
})

/** The ring a held thing gets on iOS: the surface, then ink, around it. */
const ring = (spreadDistance: number, of: typeof color.text) => ({ offsetX: 0, offsetY: 0, spreadDistance, color: of })
const heldRing = boxShadow([ring(3, color.surface), ring(5, color.text)])

export const dragAreaExhibit = defineExhibit({
  id: "drag-area",
  title: "DragArea",
  group: "Primitives",
  kind: "primitive",
  summary:
    "Things to move between places, by a pointer, a finger, a press at each end or the keyboard. The page owns the order and hears of a move once it's done.",
  code: [
    "DragArea(h, { key, places, onMove }, (dragging) =>",
    "  places.map((place) => dropTarget(dragging, place.id, Stack(h)).children(",
    "    place.items.map(({ id, label }) => draggable(dragging, id, Node(h, { label }))))))"
  ],
  variants: [axis("axis", "Axis", { vertical: "Down the page", horizontal: "Across" })],
  states: [
    { id: "idle", label: "Idle", description: "Everything where it starts, and the slot empty." },
    { id: "dragging", label: "Dragging", description: "The diagonal held, with a ring and a gap around it." },
    { id: "over-target", label: "Over target", description: "Held over the slot, which takes an ink ring." },
    { id: "dropped", label: "Dropped", description: "The diagonal in the slot, and the move told to the page." }
  ],
  surfaces: webSurfaces,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) =>
    Web.DragArea(h, dragOptions(ctx), (dragging) =>
      placesOf(ctx.state).map((place) =>
        Web.Stack(h, { gap: 2 })
          .key(place.id)
          .children(
            Web.Text(h, { role: "label", tone: "quiet" }).children(place.label),
            Web.dropTarget(dragging, place.id, Web.Stack(h, { gap: 2 }))
              .attr("data-over", isOver(ctx.state, place.id) ? "" : undefined)
              .children(
                place.items.map(({ id, label }) => {
                  const item = Web.draggable(dragging, id, Web.Node(h, { label }))
                  return isHeld(ctx.state, id) ? item.attrs({ "data-held": "", "aria-pressed": "true" }) : item
                })
              )
          )
      )
    ),
  renderNative: (h, ctx) =>
    Ios.DragArea(h, dragOptions(ctx), (dragging) =>
      h.view.children(
        placesOf(ctx.state).map((place) =>
          Ios.Stack(h, { gap: 2 })
            .key(place.id)
            .children(
              Ios.Text(h, { role: "label", tone: "quiet" }).children(place.label),
              Ios.dropTarget(dragging, place.id, Ios.Stack(h, { gap: 2 }))
                .style(isOver(ctx.state, place.id) ? { borderWidth: 2, borderColor: color.text } : {})
                .children(
                  place.items.map(({ id, label }) => {
                    const item = Ios.draggable(dragging, id, Ios.Node(h, { label }))
                    return isHeld(ctx.state, id) ? item.style({ zIndex: 1, boxShadow: heldRing }) : item
                  })
                )
            )
        )
      )
    )
})

/* An editable CodeLine */

const PROGRAM = ["const side = 2", "const area = side * side", "const doubled = area * 2", "const newSide = side * 2"]
/** The line the learner changes: the boy's guess, in code. */
const EDITED = 4
const fixes: Readonly<Record<string, string>> = {
  guess: "const newSide = side * 2",
  typing: "const newSide = Math.sqrt(",
  fixed: "const newSide = Math.sqrt(doubled)"
}
const lineSignal = (state: string): Signal | undefined =>
  state === "guess" ? { state: "conflict" } : state === "fixed" ? { state: "agree" } : undefined

const lineOptions = <M>(ctx: RenderContext<M>, number: number) =>
  number !== EDITED
    ? { number, dimmed: ctx.state === "fixed" }
    : {
        number,
        signal: lineSignal(ctx.state),
        editable: {
          value: fixes[ctx.state] ?? "",
          onUpdate: (value: string) => ctx.onSync({ state: value.includes("sqrt") ? "typing" : "guess" }),
          onSubmit: () => ctx.onSync({ state: "fixed" }),
          onCancel: ctx.onSync({ state: "guess" })
        }
      }

export const editableCodeLineExhibit = defineExhibit({
  id: "code-line-editable",
  title: "CodeLine, editable",
  group: "Primitives",
  kind: "primitive",
  summary:
    "A line of code the learner changes in place: a field with the line's text, named by its number. Return sends it, and Escape (a button on iOS) puts it back.",
  code: ["CodeLine(h, { number: 4, editable: { value, onUpdate, onSubmit, onCancel } })"],
  variants: [],
  states: [
    { id: "guess", label: "The guess", description: "The line as given, struck as a conflict." },
    { id: "typing", label: "Typing", description: "Changed partway, with no signal yet." },
    { id: "fixed", label: "Fixed", description: "Sent and agreed, and the other lines step back." }
  ],
  surfaces: webSurfaces,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) =>
    Web.Code(h, "Doubling a square").children(
      PROGRAM.map((text, index) => {
        const o = lineOptions(ctx, index + 1)
        const line = Web.CodeLine(h, o).key(String(index))
        return "editable" in o ? line : line.children(text)
      })
    ),
  renderNative: (h, ctx) =>
    Ios.Code(h, "Doubling a square").children(
      PROGRAM.map((text, index) => {
        const o = lineOptions(ctx, index + 1)
        const line = Ios.CodeLine(h, o).key(String(index))
        return "editable" in o ? line : line.children(text)
      })
    )
})
