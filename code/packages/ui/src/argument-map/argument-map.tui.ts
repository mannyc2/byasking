import type { OpenTui } from "@effect/ui-opentui"
import { Graph, grow, Join, Row, Stack } from "@tutor/design-system/tui"
import { PartNode } from "../stage/stage.tui.ts"
import { StatedGuess } from "../stated-guess/stated-guess.tui.ts"
import { argumentMap, type ArgumentClaim, type ArgumentMapOptions } from "./argument-map.logic.ts"

const Claim = <M>(h: OpenTui.Tags<M>, { guess, part, under }: ArgumentClaim<M>) =>
  Stack(h)
    .key(part.id)
    .children(
      PartNode(h, part),
      under.map((addition) => h.box.key(addition.id).style({ paddingLeft: 3 }).children(PartNode(h, addition))),
      guess !== undefined && StatedGuess(h, guess)
    )

/** Premises side by side over what they support, or the graph of them when the argument has steps between. */
export const ArgumentMap = <M>(h: OpenTui.Tags<M>, o: ArgumentMapOptions<M>) => {
  const map = argumentMap(o)
  if (map.layout === "linked") {
    return h.box.key(`${o.key}:graph`).children(
      Graph(h, map.graph, (id) => {
        const claim = map.claims.get(id)
        return claim === undefined ? [] : Claim(h, claim)
      })
    )
  }
  return Stack(h)
    .attr("aria-label", map.label)
    .children(
      Row(h, { gap: 4, align: "stretch" }).children(
        map.premises.map((premise) => grow(h.box).key(premise.part.id).children(Claim(h, premise)))
      ),
      map.premises.length > 0 && Join(h, map.premises.length),
      Claim(h, map.conclusion)
    )
}
