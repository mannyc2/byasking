import type { CourseId, SkillSeed } from "@tutor/domain"
import { SkillId } from "@tutor/domain"
import type { Marking } from "@tutor/core/corpus/markings"
import type { SimpleDiagram } from "@tutor/diagram/simple"
import type { DiagramSource } from "@tutor/diagram/types"
import type { AuthoredBeat } from "../../studio/beatPayload.ts"

/** A text a starter course carries, and how it is marked for citing here. */
export interface StarterSource {
  /** What citations call it: `Meno` in `[[Meno 80d]]`. */
  readonly title: string
  readonly edition: string
  readonly translator: string
  readonly licence: string
  readonly format: Marking
  readonly text: string
}

/** A drawing that goes with a skill. */
export interface StarterDiagram {
  readonly id: string
  readonly skillId: string
  readonly title: string
  readonly source: DiagramSource
}

/** A public-domain course for the catalogue: its map, its texts, its drawings and beats checked against the texts. */
export interface StarterCourse {
  readonly courseId: CourseId
  readonly title: string
  readonly description: string
  /** What the first published version says it is, for the people who start it. */
  readonly summary: string
  readonly skills: ReadonlyArray<SkillSeed>
  readonly sources: ReadonlyArray<StarterSource>
  readonly diagrams: ReadonlyArray<StarterDiagram>
  readonly beats: ReadonlyArray<AuthoredBeat>
}

export const skill = (id: string, name: string, ...prerequisites: ReadonlyArray<string>): SkillSeed => ({
  id: SkillId.make(id),
  name,
  prerequisites: prerequisites.map((one) => SkillId.make(one))
})

type DiagramScene = Extract<AuthoredBeat["scene"], { readonly _tag: "Diagram" }>

/** The same diagram in words, for a reader who can't see it: each part, then what it leads to. */
const outlineOf = ({ edges, nodes }: SimpleDiagram): DiagramScene["outline"] => {
  const named = new Map(nodes.map(({ id, text }) => [id, text]))
  return nodes.flatMap(({ id, text }) => [
    { text, depth: 0 },
    ...edges
      .filter(({ from }) => from === id)
      .map(({ against, to, words }) => ({
        text: `${against === true ? "Against" : words === undefined ? "Leads to" : words}: ${named.get(to) ?? to}`.slice(
          0,
          240
        ),
        depth: 1
      }))
  ])
}

/** A compact diagram as the stage's own Diagram scene: the same parts, edges and signals, and an outline in words. */
export const diagramScene = (diagram: SimpleDiagram): DiagramScene => ({
  _tag: "Diagram",
  label: diagram.label,
  nodes: diagram.nodes,
  edges: diagram.edges,
  outline: outlineOf(diagram),
  signals: Object.fromEntries(
    Object.entries(diagram.signals).map(([part, { link, state }]) => [
      part,
      { ...(link === undefined ? {} : { link }), ...(state === undefined || state === "own" ? {} : { state }) }
    ])
  ),
  ...(diagram.direction === undefined ? {} : { board: { direction: diagram.direction } })
})

/** A compact diagram, typed as the stage and effect-diagram both take it. */
export const simple = (diagram: Omit<SimpleDiagram, "_tag">): SimpleDiagram => ({ _tag: "Simple", ...diagram })

/** A compact diagram as the drawing of a skill, called what the diagram is. */
export const drawing = (id: string, skillId: string, source: SimpleDiagram): StarterDiagram => ({
  id,
  skillId,
  title: source.label,
  source
})

/** A part of a scene in the text's own words, plain or marked as agreeing with the rest or going against it. */
export const part = (id: string, text: string) => ({ id, text, madeBy: "source" as const })
export const agreed = (id: string, text: string) => ({ ...part(id, text), signal: { state: "agree" as const } })
export const struck = (id: string, text: string) => ({ ...part(id, text), signal: { state: "conflict" as const } })

/** A question the learner answers in words. */
export const words = (text: string) => ({ _tag: "Words" as const, says: { text } })
