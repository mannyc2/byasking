import type { Kit } from "../kit/kit.ts"
import { makerName, type ProvenanceOptions } from "./provenance.logic.ts"

export const Provenance = <M>(Ui: Kit<M>, { at, by, from, now }: ProvenanceOptions) =>
  Ui.Facts({ layout: "rows" }, [
    { label: "Made by", value: makerName(by) },
    { label: "Made", value: Ui.Time({ at, now }) },
    ...(from === undefined ? [] : [{ label: "From", value: from }])
  ])
