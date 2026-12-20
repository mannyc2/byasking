import type { OpenTui } from "@effect/ui-opentui"
import { Facts, Time } from "@tutor/design-system/tui"
import { makerName, type ProvenanceOptions } from "./provenance.logic.ts"

export const Provenance = <M>(h: OpenTui.Tags<M>, { at, by, from, now }: ProvenanceOptions) =>
  Facts(h, { layout: "rows" }, [
    { label: "Made by", value: makerName(by) },
    { label: "Made", value: Time(h, { at, now }) },
    ...(from === undefined ? [] : [{ label: "From", value: from }])
  ])
