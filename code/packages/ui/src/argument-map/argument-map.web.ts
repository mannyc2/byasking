import { Graph, Join, Stack } from "@tutor/design-system/web"
import { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { PartNode } from "../stage/stage.web.ts"
import { StatedGuess } from "../stated-guess/stated-guess.web.ts"
import { argumentMap, type ArgumentClaim, type ArgumentMapOptions } from "./argument-map.logic.ts"

const Claim = <M>(h: Html.H<M>, { guess, part, under }: ArgumentClaim<M>) =>
  Stack(h, { gap: 2 })
    .class("c-part")
    .key(part.id)
    .children(
      PartNode(h, part),
      under.map((addition) => h.div.key(addition.id).class("c-arg-under").children(PartNode(h, addition))),
      guess !== undefined && StatedGuess(h, guess)
    )

export const ArgumentMap = <M>(h: Html.H<M>, o: ArgumentMapOptions<M>) => {
  const map = argumentMap(o)
  if (map.layout === "linked") {
    return Graph(h, map.graph, (id) => {
      const claim = map.claims.get(id)
      return claim === undefined ? View.text("") : Claim(h, claim)
    })
  }
  return h.div
    .class("c-arg")
    .attrs({ role: "group", "aria-label": map.label })
    .children(
      h.div
        .class("c-arg-premises")
        .style({ "--premises": String(Math.max(1, map.premises.length)) })
        .children(map.premises.map((premise) => Claim(h, premise))),
      map.premises.length > 0 &&
        Join(h, map.premises.length)
          .class("c-arg-join")
          .attr("data-one", map.premises.length === 1 ? "" : undefined),
      h.div.class("c-arg-conclusion").children(Claim(h, map.conclusion))
    )
}
