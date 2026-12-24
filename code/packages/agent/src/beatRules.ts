/**
 * The stage's rules a schema can't say: ids that are unique and that resolve, a reason on everything the tutor puts
 * up, each link hue on one thing only, every linked phrase matched on the stage, and cues that land inside the words.
 */
import type { Cue, HostedBeat, Phrase, Scene, Signal } from "@tutor/core/hosted/beat"

interface Thing {
  readonly id: string
  readonly signal?: Signal | undefined
  readonly madeBy?: "tutor" | "learner"
  readonly why?: string
}
interface Link {
  readonly from: string
  readonly to: string
  readonly signal?: Signal | undefined
}
interface Stage {
  /** Parts, nodes, points and blocks: what can be cued, shown and linked to. */
  readonly things: ReadonlyArray<Thing>
  readonly edges: ReadonlyArray<Link>
  /** References to a part that must exist, with what holds them. */
  readonly refs: ReadonlyArray<readonly [id: string, holder: string]>
  /** More phrases that may carry a link, such as a prose block's. */
  readonly phrases: ReadonlyArray<Phrase>
}

const edgeId = (edge: Pick<Link, "from" | "to">) => `${edge.from}>${edge.to}`
const ends = (edges: ReadonlyArray<Link>) =>
  edges.flatMap((edge) => [[edge.from, `edge ${edgeId(edge)}`] as const, [edge.to, `edge ${edgeId(edge)}`] as const])

const stageOf = (scene: Scene): Stage => {
  switch (scene._tag) {
    case "ArgumentMap": {
      const edges = scene.edges ?? []
      const additions = scene.additions ?? []
      return {
        things: [...scene.premises, scene.conclusion, ...additions.map((addition) => addition.part)],
        edges,
        refs: [
          ...ends(edges),
          ...additions.map((addition) => [addition.under, `addition ${addition.part.id}`] as const)
        ],
        phrases: []
      }
    }
    case "Timeline":
      return {
        things: scene.points,
        edges: [],
        refs: scene.range ? [[scene.range.from, "the range"] as const, [scene.range.to, "the range"] as const] : [],
        phrases: []
      }
    case "CodeWalk": {
      const lines = scene.lines.map((line, index) => ({ id: String(scene.firstLine + index), signal: line.signal }))
      const note = scene.note
      return {
        things: [...lines, ...(note ? [note.part] : [])],
        edges: [],
        refs: note?.line === undefined ? [] : [[String(note.line), "the note"] as const],
        phrases: []
      }
    }
    case "Diagram": {
      const edges = scene.edges.map((edge) => ({ ...edge, signal: scene.signals[edgeId(edge)] }))
      const keys = Object.keys(scene.signals)
      const known = new Set([...scene.nodes.map((node) => node.id), ...edges.map(edgeId)])
      return {
        things: scene.nodes.map((node) => ({ ...node, signal: scene.signals[node.id] })),
        edges,
        refs: [...ends(edges), ...keys.filter((key) => !known.has(key)).map((key) => [key, "the signals"] as const)],
        phrases: []
      }
    }
    case "ArtifactBlocks":
      return scene.blocks.reduce<Stage>(
        (stage, block) => {
          const things = [...stage.things, { id: block.id }]
          switch (block._tag) {
            case "Graph":
              return {
                ...stage,
                things: [...things, ...block.nodes],
                edges: [...stage.edges, ...block.edges],
                refs: [...stage.refs, ...ends(block.edges)]
              }
            case "Prose":
              return { ...stage, things, phrases: [...stage.phrases, ...block.says] }
            default:
              return { ...stage, things }
          }
        },
        { things: [], edges: [], refs: [], phrases: [] }
      )
  }
}

const words = (phrases: ReadonlyArray<Phrase>) =>
  phrases.reduce(
    (n, phrase) => n + (typeof phrase === "string" ? phrase : phrase.text).split(/\s+/u).filter(Boolean).length,
    0
  )

const phraseLinks = (phrases: ReadonlyArray<Phrase>) =>
  phrases.flatMap((phrase) => (typeof phrase !== "string" && phrase.signal.link ? [phrase.signal.link] : []))

const duplicates = (ids: ReadonlyArray<string>) => [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))]

/** Every way `beat` breaks the stage's rules, in words; none means it can be shown. */
export const beatProblems = (beat: HostedBeat): ReadonlyArray<string> => {
  const stage = stageOf(beat.scene)
  const ids = stage.things.map((thing) => thing.id)
  const targets = new Set([...ids, ...stage.edges.map(edgeId)])
  const problems: Array<string> = duplicates(ids).map((id) => `the id ${id} is used twice`)

  for (const [id, holder] of stage.refs) if (!targets.has(id)) problems.push(`${holder} names ${id}, which isn't there`)
  for (const thing of stage.things)
    if (thing.madeBy === "tutor" && !thing.why) problems.push(`${thing.id} is the tutor's but doesn't say why`)

  // Which things each hue marks: on the stage from the start, or once a cue marks them.
  const marked = new Map<string, Set<string>>()
  const mark = (target: string, signal: Signal | null | undefined) => {
    if (signal?.link) marked.set(signal.link, (marked.get(signal.link) ?? new Set()).add(target))
  }
  for (const thing of stage.things) mark(thing.id, thing.signal)
  for (const edge of stage.edges) mark(edgeId(edge), edge.signal)
  for (const cue of beat.cues) if (cue._tag === "Mark") mark(cue.part, cue.signal)
  for (const [hue, things] of marked)
    if (things.size > 1) problems.push(`${hue} marks ${things.size} things; a hue names one thing`)

  const said = [...beat.says, ...(beat.ask?.says ?? []), ...stage.phrases]
  for (const hue of new Set(phraseLinks(said)))
    if (!marked.has(hue)) problems.push(`the words use ${hue}, but nothing on the stage carries it`)

  const total = words(beat.says)
  for (const cue of beat.cues) problems.push(...cueProblems(cue, targets, total))
  return problems
}

const cueProblems = (cue: Cue, targets: ReadonlySet<string>, total: number): ReadonlyArray<string> => [
  ...(targets.has(cue.part) ? [] : [`a cue names ${cue.part}, which isn't on the stage`]),
  ...(cue.word > total ? [`a cue waits for word ${cue.word}, but only ${total} are said`] : [])
]
