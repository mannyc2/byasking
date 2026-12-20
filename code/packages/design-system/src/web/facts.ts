import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { Fact, FactsOptions } from "../options/facts.ts"

/** Labelled values, as a description list. */
export const Facts = <M, R = never>(h: Html.H<M>, o: FactsOptions, facts: ReadonlyArray<Fact<View.Input<M, R>>>) =>
  h.dl
    .class("p-facts")
    .attr("data-layout", o.layout)
    .children(
      facts.map((fact, i) =>
        h.div.class("p-fact").key(`${i}:${fact.label}`).children(h.dt.children(fact.label), h.dd.children(fact.value))
      )
    )
