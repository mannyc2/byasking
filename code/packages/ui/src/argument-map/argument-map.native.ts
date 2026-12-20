import type { Native } from "@effect/ui-native"
import { Graph, Stack } from "@tutor/design-system/native"
import { color } from "@tutor/design-system/native/theme"
import { space } from "@tutor/design-system/tokens"
import { keyed } from "../stage/keyed.native.ts"
import { PartNode } from "../stage/stage.native.ts"
import { StatedGuess } from "../stated-guess/stated-guess.native.ts"
import { argumentMap, type ArgumentClaim, type ArgumentMapOptions } from "./argument-map.logic.ts"

const Claim = <M>(h: Native.Tags<M>, { guess, part, under }: ArgumentClaim<M>) =>
  Stack(h, { gap: 2 })
    .key(part.id)
    .children(
      PartNode(h, part),
      under.map((addition) => h.view.key(addition.id).style({ marginLeft: space[5] }).children(PartNode(h, addition))),
      guess !== undefined && StatedGuess(h, guess)
    )

/** A phone is too narrow for premises side by side, so they stack over the conclusion, as they do in a narrow window. */
export const ArgumentMap = <M>(h: Native.Tags<M>, o: ArgumentMapOptions<M>) => {
  const map = argumentMap(o)
  if (map.layout === "linked") {
    return keyed(
      `${o.key}:graph`,
      Graph(h, map.graph, (id) => {
        const claim = map.claims.get(id)
        return claim === undefined ? [] : Claim(h, claim)
      })
    )
  }
  return h.view.props({ role: "group", accessibilityLabel: map.label }).children(
    Stack(h, { gap: 3 }).children(map.premises.map((premise) => Claim(h, premise))),
    map.premises.length > 0 &&
      h.view.prop("accessibilityElementsHidden", true).style({
        alignSelf: "center",
        width: 1,
        height: space[10],
        marginTop: space[2],
        backgroundColor: color.lineStrong
      }),
    Claim(h, map.conclusion)
  )
}
