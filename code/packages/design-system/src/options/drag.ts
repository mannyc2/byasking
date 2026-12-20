/**
 * Moving things between places: a premise into a slot, or a list into
 * another order. The page owns the order and hears of a move once it's done.
 * A move in progress goes through the steps here on every surface, whether a
 * finger, a mouse or the keyboard makes it.
 */
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import type { Axis } from "./layout.ts"

/** One thing that can be moved. */
export const DragItem = Schema.Struct({
  /** Unique in the whole area. */
  id: Schema.String,
  /** What it's called when it moves: the node's own words, or a short name for them. */
  label: Schema.String
})
export type DragItem = typeof DragItem.Type

/** Somewhere a thing can be: a slot, a list, or the row it all starts in. */
export const DropPlace = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  /** What's in it now, in order. */
  items: Schema.Array(DragItem),
  /** The most it takes. 1 is a slot. Without it there's always room. */
  holds: Schema.optional(Schema.Int)
})
export type DropPlace = typeof DropPlace.Type
export type DropPlaces = ReadonlyArray<DropPlace>

/** A place, and the position in it, counted without the thing that's moving. */
export const DragSpot = Schema.Struct({ place: Schema.String, index: Schema.Int })
export type DragSpot = typeof DragSpot.Type

/** A move that's done: take `item` out at `from`, then put it in at `to`. `moveItem` does it. */
export const DragMove = Schema.Struct({ item: Schema.String, from: DragSpot, to: DragSpot })
export type DragMove = typeof DragMove.Type

export interface DragAreaOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly places: DropPlaces
  /** The way things run inside a place. Down the page when left out. */
  readonly axis?: Axis
  readonly disabled?: boolean
  /** Rule out a move with `holds`, not here: by now screen readers have said it's done. */
  readonly onMove: (move: DragMove) => M
}

/** What picked it up: a key, a press that the next press answers, or a pointer that still holds it. */
export const DragBy = Schema.Literals(["key", "press", "pointer"])
export type DragBy = typeof DragBy.Type

const held = { item: Schema.String, from: DragSpot, by: DragBy, said: Schema.String }

/** `said` is what a screen reader hears about the last step. */
export const DragState = UiSchema.TaggedEnum({
  Idle: { said: Schema.String },
  /** Picked up, and not over anywhere that can take it. */
  Held: held,
  /** Picked up, and it would land at `to`. */
  Over: { ...held, to: DragSpot }
})
export type DragState = typeof DragState.Type

export const DragStep = UiSchema.TaggedEnum({
  /** A pointer took hold of it. */
  PickedUp: { item: Schema.String },
  /** The pointer is over this spot, or over none. */
  PointedAt: { to: Schema.NullOr(DragSpot) },
  /** Picks it up, puts it down when it's the one held, or puts the one held where it is. */
  PressedItem: { item: Schema.String, by: DragBy },
  /** Puts the one held at the end of this place. */
  PressedPlace: { place: Schema.String },
  PressedKey: { key: Schema.String },
  PutDown: {},
  Cancelled: {}
})
export type DragStep = typeof DragStep.Type

/** Nothing is moving. */
export const dragIdle: DragState = DragState.Idle({ said: "" })

const sameSpot = (a: DragSpot, b: DragSpot) => a.place === b.place && a.index === b.index
const placeNamed = (places: DropPlaces, id: string) => places.find((place) => place.id === id)

const spotOf = (places: DropPlaces, item: string): DragSpot | undefined => {
  for (const place of places) {
    const index = place.items.findIndex(({ id }) => id === item)
    if (index !== -1) return { place: place.id, index }
  }
  return undefined
}

const labelOf = (places: DropPlaces, item: string): string =>
  places.flatMap(({ items }) => items).find(({ id }) => id === item)?.label ?? item

/** Whether a place can take the thing that came from `from`. Its own place always can. */
const hasRoom = (place: DropPlace, from: DragSpot): boolean =>
  place.id === from.place || place.holds === undefined || place.items.length < place.holds

/** The last position in a place once the thing has left where it was. */
const lastIn = (place: DropPlace, from: DragSpot): number => place.items.length - (place.id === from.place ? 1 : 0)

const spotIn = (place: DropPlace, index: number, from: DragSpot): DragSpot => ({
  place: place.id,
  index: Math.max(0, Math.min(index, lastIn(place, from)))
})

/** "2 of 3 in Premises", or "in Conclusion" when it takes only one. */
const whereWords = (places: DropPlaces, { index, place }: DragSpot, from: DragSpot): string => {
  const to = placeNamed(places, place)
  if (to === undefined) return ""
  return to.holds === 1 ? `in ${to.label}` : `${index + 1} of ${lastIn(to, from) + 1} in ${to.label}`
}

const howWords: Record<DragBy, string> = {
  key: " Press an arrow key to move it, Space to put it down, or Escape to cancel.",
  press: " Press a place to put it there, or press it again to leave it.",
  pointer: ""
}

const upperFirst = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/**
 * The state as it still holds. The page can change what's in a place while
 * something is held, and then the hold ends, since the spots it counted from
 * are gone.
 */
export const dragNow = (state: DragState, places: DropPlaces): DragState => {
  if (DragState.is("Idle")(state)) return state
  const at = spotOf(places, state.item)
  if (at === undefined || !sameSpot(at, state.from)) return dragIdle
  if (DragState.is("Held")(state)) return state
  const to = placeNamed(places, state.to.place)
  return to !== undefined && hasRoom(to, state.from) && state.to.index <= lastIn(to, state.from)
    ? state
    : DragState.Held({ item: state.item, from: state.from, by: state.by, said: state.said })
}

type Holding = Exclude<DragState, { readonly _tag: "Idle" }>

const over = (places: DropPlaces, { by, from, item }: Holding, to: DragSpot): DragState =>
  DragState.Over({ item, from, by, to, said: upperFirst(whereWords(places, to, from)) })

const leave = (places: DropPlaces, { item }: Holding): DragState =>
  DragState.Idle({ said: `${labelOf(places, item)} is still where it was.` })

export interface DragOutcome {
  readonly state: DragState
  /** Set once something was put down somewhere else. */
  readonly move?: DragMove
}

const putDown = (places: DropPlaces, state: Holding, to: DragSpot): DragOutcome => {
  const { from, item } = state
  if (sameSpot(from, to)) return { state: leave(places, state) }
  return {
    state: DragState.Idle({ said: `${labelOf(places, item)} is now ${whereWords(places, to, from)}.` }),
    move: { item, from, to }
  }
}

/** Puts it in a place, or says why that place can't have it and keeps hold of it. */
const putIn = (places: DropPlaces, state: Holding, id: string, index: number): DragOutcome => {
  const place = placeNamed(places, id)
  if (place === undefined) return { state }
  return hasRoom(place, state.from)
    ? putDown(places, state, spotIn(place, index, state.from))
    : { state: { ...state, said: `${place.label} is full.` } }
}

const pickUp = (places: DropPlaces, item: string, by: DragBy): DragState => {
  const from = spotOf(places, item)
  if (from === undefined) return dragIdle
  const said = `Picked up ${labelOf(places, item)}, ${whereWords(places, from, from)}.${howWords[by]}`
  return DragState.Over({ item, from, by, to: from, said })
}

/**
 * Where an arrow takes it. Along the axis it goes one position on, and past
 * the end of a place into the next. Across the axis it goes to the next
 * place at once. Places with no room are passed over.
 */
const spotByKey = (places: DropPlaces, state: Holding, key: string, axis: Axis): DragSpot | undefined => {
  const at = DragState.is("Over")(state) ? state.to : state.from
  const open = places.filter((place) => hasRoom(place, state.from))
  const here = open.findIndex(({ id }) => id === at.place)
  const place = open[here]
  if (place === undefined) return undefined
  const last = lastIn(place, state.from)
  const spot = (to: DropPlace | undefined, index: number) =>
    to === undefined ? undefined : spotIn(to, index, state.from)
  const [back, on, before, after] =
    axis === "horizontal"
      ? ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]
      : ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]
  switch (key) {
    case on:
      return at.index < last ? spot(place, at.index + 1) : spot(open[here + 1], 0)
    case back:
      return at.index > 0 ? spot(place, at.index - 1) : spot(open[here - 1], Infinity)
    case after:
      return spot(open[here + 1], at.index)
    case before:
      return spot(open[here - 1], at.index)
    case "Home":
      return spot(place, 0)
    case "End":
      return spot(place, last)
    default:
      return undefined
  }
}

/** The keys that mean something while a thing is held. The rest stay the page's. */
export const isDragKey = (key: string): boolean =>
  key.startsWith("Arrow") || key === "Home" || key === "End" || key === "Escape"

/** One step of a move. A step that no longer fits, such as a late pointer, changes nothing. */
export const dragStep = (
  before: DragState,
  step: DragStep,
  places: DropPlaces,
  axis: Axis = "vertical"
): DragOutcome => {
  const state = dragNow(before, places)
  if (DragStep.is("PickedUp")(step)) return { state: pickUp(places, step.item, "pointer") }
  if (DragState.is("Idle")(state)) {
    return { state: DragStep.is("PressedItem")(step) ? pickUp(places, step.item, step.by) : state }
  }
  return DragStep.match(step, {
    PickedUp: () => ({ state }),
    PointedAt: ({ to }) => {
      const place = to === null ? undefined : placeNamed(places, to.place)
      if (place !== undefined && to !== null && hasRoom(place, state.from)) {
        return { state: over(places, state, spotIn(place, to.index, state.from)) }
      }
      const { by, from, item } = state
      return { state: DragState.Held({ item, from, by, said: place === undefined ? "" : `${place.label} is full.` }) }
    },
    PressedItem: ({ item }) => {
      if (item === state.item) {
        return DragState.is("Over")(state) ? putDown(places, state, state.to) : { state: leave(places, state) }
      }
      const at = spotOf(places, item)
      return at === undefined ? { state } : putIn(places, state, at.place, at.index)
    },
    PressedPlace: ({ place }) => putIn(places, state, place, Infinity),
    PressedKey: ({ key }) => {
      if (key === "Escape") return { state: leave(places, state) }
      const to = spotByKey(places, state, key, axis)
      return { state: to === undefined ? state : over(places, state, to) }
    },
    PutDown: () => (DragState.is("Over")(state) ? putDown(places, state, state.to) : { state: leave(places, state) }),
    Cancelled: () => ({ state: leave(places, state) })
  })
}

/** The places after a move, for the page's answer to `onMove`. */
export const moveItem = <P extends DropPlace>(
  places: ReadonlyArray<P>,
  { item, to }: Pick<DragMove, "item" | "to">
): ReadonlyArray<P> => {
  const moving = places.flatMap(({ items }) => items).find(({ id }) => id === item)
  if (moving === undefined) return places
  return places.map((place) => {
    const rest = place.items.filter(({ id }) => id !== item)
    return { ...place, items: place.id === to.place ? rest.toSpliced(to.index, 0, moving) : rest }
  })
}

/** Where to draw that a thing would land: the place, and the item it would be next to. */
export interface DropMark {
  readonly place: string
  readonly beside?: { readonly item: string; readonly side: "before" | "after" }
}

/** `undefined` while nothing is held, or while it would land where it is. */
export const dropMark = (state: DragState, places: DropPlaces): DropMark | undefined => {
  const now = dragNow(state, places)
  if (!DragState.is("Over")(now) || sameSpot(now.from, now.to)) return undefined
  const { item, to } = now
  const others = (placeNamed(places, to.place)?.items ?? []).filter(({ id }) => id !== item)
  const next = others[to.index]
  const last = others.at(-1)
  if (next !== undefined) return { place: to.place, beside: { item: next.id, side: "before" } }
  return last === undefined ? { place: to.place } : { place: to.place, beside: { item: last.id, side: "after" } }
}

/** A box on the screen, however the surface measures it. */
export interface DragBox {
  readonly id: string
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/**
 * The spot under a point, for a surface whose toolkit has no drop targets of
 * its own. A thing lands before the first one whose middle is past the point.
 */
export const spotAt = (
  point: { readonly x: number; readonly y: number },
  boxes: { readonly places: ReadonlyArray<DragBox>; readonly items: ReadonlyArray<DragBox> },
  places: DropPlaces,
  item: string,
  axis: Axis = "vertical"
): DragSpot | null => {
  const inside = (box: DragBox) =>
    point.x >= box.x && point.x < box.x + box.width && point.y >= box.y && point.y < box.y + box.height
  const place = placeNamed(places, boxes.places.find(inside)?.id ?? "")
  if (place === undefined) return null
  const others = place.items.filter(({ id }) => id !== item)
  const index = others.findIndex(({ id }) => {
    const box = boxes.items.find((each) => each.id === id)
    if (box === undefined) return false
    return axis === "horizontal" ? point.x < box.x + box.width / 2 : point.y < box.y + box.height / 2
  })
  return { place: place.id, index: index === -1 ? others.length : index }
}
