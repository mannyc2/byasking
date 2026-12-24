/**
 * A diagram in words, for a screen reader, a terminal and a search: what the whole is, then each part, then what leads
 * from it. It reads the type's own catalog of parts, so it covers every type without knowing any.
 */
import * as Diagram from "@effect-diagram/core/Diagram"
import * as Part from "@effect-diagram/doc/Part"
import { describeSignal, type Signal } from "@tutor/design-system/options"
import { Option, Predicate } from "effect"
import { signalOfClass } from "./look.ts"
import type { DiagramOutlineLine } from "./types.ts"

/** The most lines an outline keeps, so a huge diagram's words stay small enough to store and to send. */
const MAX_LINES = 400

const field = (element: unknown, name: string | undefined): string => {
  if (name === undefined || !Predicate.isObject(element)) return ""
  const value = element[name]
  return typeof value === "string" ? value.trim() : typeof value === "number" ? value.toString() : ""
}

/** A chart row's numbers, one for each series. */
const numbersOf = (element: unknown): string => {
  const values = Predicate.isObject(element) ? element["values"] : undefined
  return Array.isArray(values) ? values.filter((value) => typeof value === "number").join(", ") : ""
}

/** The signal a part is drawn with: its own, and what the learner made is theirs. */
const shownSignal = (classes: string): Signal | undefined =>
  classes.split(" ").includes("made-learner") ? { ...signalOfClass(classes), state: "own" } : signalOfClass(classes)

/** A part's own words by its key on a board (`nodes/a`): a line without any is told by its ends, else by its id. */
export const partWords = (diagram: Diagram.Diagram<unknown, unknown>, model: unknown, key: string): string => {
  const ref = Option.getOrUndefined(Part.fromKey(key))
  const keying = diagram.collections.find((collection) => collection.key === ref?.collection)
  if (ref === undefined || keying === undefined) return key
  const wordsIn = (collection: string, element: unknown) =>
    field(element, diagram.catalog.collections.find((one) => one.key === collection)?.label)
  const element = Part.keyed(model, keying).find(([id]) => id === ref.id)?.[1]
  const words = wordsIn(keying.key, element)
  const [from, to] = [field(element, keying.ends?.[0]), field(element, keying.ends?.[1])]
  if (words !== "" || from === "" || to === "") return words || ref.id
  const nameOf = (end: string) => {
    const named = diagram.collections
      .filter(({ ends }) => ends === undefined)
      .flatMap((parts) => Part.keyed(model, parts).map(([id, part]) => [id, wordsIn(parts.key, part)] as const))
    return `“${named.find(([id]) => id === end)?.[1] || end}”`
  }
  return `${nameOf(from)} to ${nameOf(to)}`
}

/** One part, read: its words, what its signal means, and the keys of the parts it joins when it joins two. */
interface Entry {
  readonly key: string
  readonly words: string
  readonly marked: string
  readonly ends: readonly [from: string, to: string] | undefined
  readonly against: boolean
}

/** One collection's parts. Its lines are told under the parts they leave, or in their own order when that is `ordered`. */
interface Group {
  readonly lines: boolean
  readonly ordered: boolean
  readonly entries: ReadonlyArray<Entry>
}

const groupsOf = (diagram: Diagram.Diagram<unknown, unknown>, model: unknown): ReadonlyArray<Group> =>
  diagram.catalog.collections.flatMap((collection): ReadonlyArray<Group> => {
    const keying = diagram.collections.find(({ key }) => key === collection.key)
    if (keying === undefined) return []
    const entries = Part.keyed(model, keying).map(([key, element]): Entry => {
      const value = typeof collection.value === "string" ? field(element, collection.value) : numbersOf(element)
      const label = field(element, collection.label)
      const signal = describeSignal(shownSignal(field(element, "class")))
      const [from, to] = [field(element, keying.ends?.[0]), field(element, keying.ends?.[1])]
      return {
        key,
        words: label !== "" && value !== "" ? `${label}: ${value}` : label + value,
        marked: signal === undefined ? "" : `, ${signal}`,
        ends: from === "" || to === "" ? undefined : [from, to],
        against: field(element, "head") === "cross"
      }
    })
    return [{ lines: keying.ends !== undefined, ordered: collection.order, entries }]
  })

/**
 * The diagram's outline: its description, then each part with the lines that leave it beneath. Lines whose order
 * carries the meaning, a sequence's messages, stay in that order on their own.
 */
export const outlineOf = (
  diagram: Diagram.Diagram<unknown, unknown>,
  model: unknown
): ReadonlyArray<DiagramOutlineLine> => {
  const groups = groupsOf(diagram, model)
  const names = new Map(
    groups.flatMap(({ entries, lines }) =>
      lines ? [] : entries.map(({ key, words }): [string, string] => [key, words === "" ? key : words])
    )
  )
  const nameOf = (key: string) => `“${names.get(key) ?? key}”`
  const saidAfter = ({ marked, words }: Entry) => (words === "" ? marked : `: ${words}${marked}`)
  /** Told under the part it leaves, when order says nothing and that part is in the outline. */
  const nests = ({ ordered }: Group, { ends }: Entry) => !ordered && ends !== undefined && names.has(ends[0])

  const leaving = new Map<string, Array<DiagramOutlineLine>>()
  for (const group of groups) {
    for (const entry of group.entries) {
      if (entry.ends === undefined || !nests(group, entry)) continue
      const [from, to] = entry.ends
      const text = `${entry.against ? "Argues against" : "Leads to"} ${nameOf(to)}${saidAfter(entry)}`
      leaving.set(from, [...(leaving.get(from) ?? []), { text, depth: 2 }])
    }
  }
  const told = (group: Group, entry: Entry): ReadonlyArray<DiagramOutlineLine> => {
    if (!group.lines) {
      // A part with neither an id nor words is keyed by its place, which says nothing to a reader.
      if (entry.words === "" && entry.key.startsWith("#")) return []
      const text = `${names.get(entry.key) ?? entry.key}${entry.marked}`
      return [{ text, depth: 1 }, ...(leaving.get(entry.key) ?? [])]
    }
    if (entry.ends === undefined) return entry.words === "" ? [] : [{ text: entry.words + entry.marked, depth: 1 }]
    if (nests(group, entry)) return []
    const [from, to] = entry.ends
    return [{ text: `${nameOf(from)} to ${nameOf(to)}${saidAfter(entry)}`, depth: 1 }]
  }
  return [
    { text: Diagram.describe(diagram, model), depth: 0 },
    ...groups.flatMap((group) => group.entries.flatMap((entry) => told(group, entry)))
  ].slice(0, MAX_LINES)
}
