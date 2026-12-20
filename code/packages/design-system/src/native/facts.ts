import type { Native } from "@effect/ui-native"
import type { Fact, FactsOptions } from "../options/facts.ts"
import { space } from "../tokens.ts"
import { Text } from "./text.ts"

/** Labelled values. A value that's a string becomes body text; anything else is drawn as it is. */
export const Facts = <M, R = never>(
  h: Native.Tags<M>,
  o: FactsOptions,
  facts: ReadonlyArray<Fact<string | Native.NoTextInput<M, R>>>
) => {
  const rows = o.layout === "rows"
  return h.view
    .style(rows ? { gap: space[2] } : { flexDirection: "row", flexWrap: "wrap", columnGap: space[8], rowGap: space[3] })
    .children(
      facts.map((fact, i) =>
        h.view
          .key(`${i}:${fact.label}`)
          .style(rows ? { flexDirection: "row", gap: space[4] } : { flexShrink: 1 })
          .children(
            Text(h, { role: "small", tone: "muted" })
              .style(rows ? { width: "32%", lineHeight: 24, flexShrink: 0 } : {})
              .children(fact.label),
            typeof fact.value === "string"
              ? Text(h)
                  .style(rows ? { flexGrow: 1 } : {})
                  .children(fact.value)
              : fact.value
          )
      )
    )
}
