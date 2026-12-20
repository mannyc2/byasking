import { describe, expect, it } from "@effect/vitest"
import {
  DragState,
  DragStep,
  dragIdle,
  dragNow,
  dragStep,
  type DropPlaces,
  dropMark,
  isDragKey,
  moveItem,
  spotAt
} from "../src/options/index.ts"

const item = (id: string) => ({ id, label: id.toUpperCase() })
/** Three premises and two slots, one of them taken. */
const places: DropPlaces = [
  { id: "premises", label: "Premises", items: [item("a"), item("b"), item("c")] },
  { id: "taken", label: "First step", items: [item("x")], holds: 1 },
  { id: "free", label: "Conclusion", items: [], holds: 1 }
]

/** Runs steps from nothing held, and gives the last outcome. */
const run = (steps: ReadonlyArray<DragStep>, axis?: "horizontal" | "vertical") =>
  steps.reduce<ReturnType<typeof dragStep>>(({ state }, step) => dragStep(state, step, places, axis), {
    state: dragIdle
  })
const pick = DragStep.PressedItem({ item: "b", by: "key" })
const key = (key: string) => DragStep.PressedKey({ key })
const to = (state: DragState) => (DragState.is("Over")(state) ? state.to : undefined)

describe("a move by the keyboard", () => {
  it("picks up, moves, and puts down with the words for each", () => {
    expect(run([pick]).state.said).toBe(
      "Picked up B, 2 of 3 in Premises. Press an arrow key to move it, Space to put it down, or Escape to cancel."
    )
    const moved = run([pick, key("ArrowDown")])
    expect(to(moved.state)).toEqual({ place: "premises", index: 2 })
    expect(moved.state.said).toBe("3 of 3 in Premises")
    const done = run([pick, key("ArrowDown"), pick])
    expect(done.move).toEqual({
      item: "b",
      from: { place: "premises", index: 1 },
      to: { place: "premises", index: 2 }
    })
    expect(done.state).toEqual(DragState.Idle({ said: "B is now 3 of 3 in Premises." }))
  })

  it("goes past the end of a place into the next with room, and back", () => {
    const past = run([pick, key("End"), key("ArrowDown")])
    expect(to(past.state)).toEqual({ place: "free", index: 0 })
    expect(past.state.said).toBe("In Conclusion")
    expect(run([pick, key("End"), key("ArrowDown"), pick]).state.said).toBe("B is now in Conclusion.")
    expect(to(run([pick, key("ArrowRight"), key("ArrowUp")]).state)).toEqual({ place: "premises", index: 2 })
    // Nothing is past the last place, so it stays.
    expect(to(run([pick, key("ArrowRight"), key("ArrowRight")]).state)).toEqual({ place: "free", index: 0 })
  })

  it("turns its arrows with the places", () => {
    expect(to(run([pick, key("ArrowRight")], "horizontal").state)).toEqual({ place: "premises", index: 2 })
    expect(to(run([pick, key("ArrowDown")], "horizontal").state)).toEqual({ place: "free", index: 0 })
  })

  it("leaves it where it was on Escape, or when it's put down in place", () => {
    for (const steps of [
      [pick, key("ArrowDown"), key("Escape")],
      [pick, pick],
      [pick, key("ArrowDown"), key("ArrowUp"), pick]
    ]) {
      const left = run(steps)
      expect(left.move).toBeUndefined()
      expect(left.state).toEqual(DragState.Idle({ said: "B is still where it was." }))
    }
  })

  it("takes only its own keys, and nothing while nothing is held", () => {
    expect(["ArrowUp", "Home", "End", "Escape"].every(isDragKey)).toBe(true)
    expect(["Tab", "a", "Enter"].some(isDragKey)).toBe(false)
    expect(run([key("ArrowDown")]).state).toEqual(dragIdle)
  })
})

describe("a move by presses", () => {
  const press = (item: string) => DragStep.PressedItem({ item, by: "press" })

  it("puts the one held at the end of a place, or where another one is", () => {
    expect(run([press("a"), DragStep.PressedPlace({ place: "free" })]).move?.to).toEqual({ place: "free", index: 0 })
    expect(run([press("a"), press("c")]).move?.to).toEqual({ place: "premises", index: 2 })
    expect(run([press("a"), DragStep.PressedPlace({ place: "premises" })]).move?.to).toEqual({
      place: "premises",
      index: 2
    })
  })

  it("says when a place is full, and keeps hold", () => {
    const full = run([press("a"), press("x")])
    expect(full.move).toBeUndefined()
    expect(full.state).toMatchObject({ _tag: "Over", item: "a", said: "First step is full." })
    expect(run([press("a"), press("x"), press("c")]).move?.item).toBe("a")
  })
})

describe("a move by a pointer", () => {
  const start = DragStep.PickedUp({ item: "a" })
  const over = (place: string, index: number) => DragStep.PointedAt({ to: { place, index } })

  it("lands where it was let go", () => {
    expect(run([start, over("free", 0), DragStep.PutDown()]).move?.to).toEqual({ place: "free", index: 0 })
  })

  it("is held over nothing, and goes back when it's let go there or over a full place", () => {
    const out = run([start, DragStep.PointedAt({ to: null })])
    expect(out.state._tag).toBe("Held")
    expect(dragStep(out.state, DragStep.PutDown(), places).move).toBeUndefined()
    const full = run([start, over("taken", 0)])
    expect(full.state).toMatchObject({ _tag: "Held", said: "First step is full." })
    expect(dragStep(full.state, DragStep.PutDown(), places).state._tag).toBe("Idle")
  })

  it("ignores a pointer that comes after the move is over", () => {
    expect(run([start, DragStep.Cancelled(), over("free", 0), DragStep.PutDown()]).move).toBeUndefined()
  })
})

describe("when the page changes the places under a move", () => {
  const held = run([pick, key("ArrowRight")]).state

  it("lets go of a thing that's gone or somewhere else", () => {
    expect(dragNow(held, [{ id: "premises", label: "Premises", items: [item("a")] }])).toEqual(dragIdle)
    expect(dragNow(held, moveItem(places, { item: "a", to: { place: "free", index: 0 } }))).toEqual(dragIdle)
  })

  it("keeps hold when only the place it was over has filled up", () => {
    const filled = moveItem(places, { item: "x", to: { place: "free", index: 0 } })
    expect(dragNow(held, filled)._tag).toBe("Held")
  })
})

describe("what a move does to the places", () => {
  it("takes the thing out, then puts it in", () => {
    const ids = (after: DropPlaces) => after.map(({ items }) => items.map(({ id }) => id).join(""))
    expect(ids(moveItem(places, { item: "a", to: { place: "premises", index: 2 } }))).toEqual(["bca", "x", ""])
    expect(ids(moveItem(places, { item: "a", to: { place: "free", index: 0 } }))).toEqual(["bc", "x", "a"])
    expect(moveItem(places, { item: "gone", to: { place: "free", index: 0 } })).toBe(places)
  })

  it("marks where a thing would land, unless that's where it is", () => {
    const mark = (...steps: ReadonlyArray<DragStep>) => dropMark(run(steps).state, places)
    expect(mark()).toBeUndefined()
    expect(mark(pick)).toBeUndefined()
    expect(mark(pick, key("ArrowUp"))).toEqual({ place: "premises", beside: { item: "a", side: "before" } })
    expect(mark(pick, key("ArrowDown"))).toEqual({ place: "premises", beside: { item: "c", side: "after" } })
    expect(mark(pick, key("ArrowRight"))).toEqual({ place: "free" })
  })

  it("finds the spot under a finger by the middles of what's there", () => {
    const row = (id: string, y: number, height = 40) => ({ id, x: 0, y, width: 100, height })
    const boxes = {
      places: [row("premises", 0, 120), row("free", 200)],
      items: [row("a", 0), row("b", 40), row("c", 80)]
    }
    const at = (x: number, y: number, axis?: "horizontal") => spotAt({ x, y }, boxes, places, "a", axis)
    expect(at(50, 50)).toEqual({ place: "premises", index: 0 })
    expect(at(50, 70)).toEqual({ place: "premises", index: 1 })
    expect(at(50, 110)).toEqual({ place: "premises", index: 2 })
    expect(at(50, 210)).toEqual({ place: "free", index: 0 })
    expect(at(50, 150)).toBeNull()
    expect(at(10, 110, "horizontal")).toEqual({ place: "premises", index: 0 })
  })
})
