import type { CourseId, SkillSeed } from "@tutor/domain"
import { SkillId } from "@tutor/domain"
import type { DiagramSource, SimpleDiagram } from "@tutor/diagram"
import type { IngestFormat } from "../../ingest/splitters.ts"
import type { AuthoredBeat } from "../../studio/beatPayload.ts"

/** A text a starter course carries, in the format it is written in here. */
export interface StarterSource {
  /** What citations call it: `Meno` in `[[Meno 80d]]`. */
  readonly title: string
  readonly edition: string
  readonly translator: string
  readonly licence: string
  readonly format: IngestFormat
  readonly text: string
}

/** A drawing that goes with a skill: checked by effect-diagram before the course is published. */
export interface StarterDiagram {
  readonly id: string
  readonly skillId: SkillId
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
