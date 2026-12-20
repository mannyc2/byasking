import type { GraphOptions } from "@tutor/design-system/options"
import type { ArgumentMapScene, ScenePart } from "../session-shell/beat.logic.ts"
import { chainEdges, partsGraph } from "../stage/parts.logic.ts"
import { type StageContext, type StagePart, stageView } from "../stage/stage.logic.ts"
import type { StatedGuessOptions } from "../stated-guess/stated-guess.logic.ts"

/** Premises, what they lead to, and what the learner put under them. */
export interface ArgumentMapOptions<M> extends StageContext<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly scene: ArgumentMapScene
  /** What the tutor made of the learner's words, stated under the part it's about. */
  readonly guess?: (StatedGuessOptions<M> & { readonly under: string }) | undefined
}

/** A premise or the conclusion, and what sits under it. */
export interface ArgumentClaim<M> {
  readonly part: StagePart<M>
  readonly under: ReadonlyArray<StagePart<M>>
  readonly guess: StatedGuessOptions<M> | undefined
}

export type ArgumentMapView<M> = {
  readonly label: string
} & (
  | {
      readonly layout: "converging"
      readonly premises: ReadonlyArray<ArgumentClaim<M>>
      readonly conclusion: ArgumentClaim<M>
    }
  | { readonly layout: "linked"; readonly graph: GraphOptions; readonly claims: ReadonlyMap<string, ArgumentClaim<M>> }
)

export const argumentMap = <M>({ guess, key, scene, ...stage }: ArgumentMapOptions<M>): ArgumentMapView<M> => {
  const { additions = [], conclusion, edges = [], label, layout, premises } = scene
  const parts = [...premises, conclusion]
  const view = stageView(key, stage, [...parts, ...edges, ...additions.map(({ part }) => part)])
  const claim = (part: ScenePart): ArgumentClaim<M> => ({
    part: view.part(part),
    under: additions.filter(({ under }) => under === part.id).map((addition) => view.part(addition.part)),
    guess: guess?.under === part.id ? guess : undefined
  })
  if (layout === "converging") return { label, layout, premises: premises.map(claim), conclusion: claim(conclusion) }
  const leads =
    layout === "chain"
      ? chainEdges(
          parts.map(({ id }) => id),
          edges
        )
      : edges
  return {
    label,
    layout: "linked",
    graph: partsGraph(label, parts, leads),
    claims: new Map(parts.map((part) => [part.id, claim(part)]))
  }
}
