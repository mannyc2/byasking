/**
 * Whose a part is. What the text itself says is drawn with `made-source`, and a learner can press it, mark it and join
 * things to it, but not change it: it is the text, not a reading of it (decision 13).
 */
import * as Part from "@effect-diagram/doc/Part"
import * as Patch from "@effect-diagram/doc/Patch"
import { Predicate } from "effect"
import type { AnyDiagram } from "./engine.ts"
import { partWords } from "./outline.ts"

/** One of the text's own parts: its key on the board, and what it says, whatever signal it carries. */
interface SourcePart {
  readonly key: string
  readonly content: unknown
}

const sourceParts = (diagram: AnyDiagram, encoded: unknown): ReadonlyArray<SourcePart> =>
  diagram.collections.flatMap((keying) =>
    Part.keyed(encoded, keying).flatMap(([id, element]): ReadonlyArray<SourcePart> => {
      const classes = Predicate.isObject(element) ? element["class"] : undefined
      if (!Predicate.isObject(element) || typeof classes !== "string") return []
      const names = classes.split(/\s+/)
      if (!names.includes("made-source")) return []
      const kept = names.filter((name) => !name.startsWith("sig-"))
      return [{ key: Part.key({ collection: keying.key, id }), content: { ...element, class: kept.join(" ") } }]
    })
  )

/** Why a change can't be made, when it edits, removes, reorders or moves something the text says. */
export const sourceRefusal = (
  diagram: AnyDiagram,
  before: unknown,
  after: unknown,
  held: string | undefined
): string | undefined => {
  const was = sourceParts(diagram, before)
  const keys = new Set(was.map(({ key }) => key))
  const now = sourceParts(diagram, after).filter(({ key }) => keys.has(key))
  const touched = was.find(
    ({ content, key }, i) => key === held || now[i]?.key !== key || !Patch.same(now[i].content, content)
  )
  return touched === undefined
    ? undefined
    : `“${partWords(diagram, before, touched.key)}” is what the text says, so it can't be changed`
}
