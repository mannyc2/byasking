import { DateField } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { webKit } from "../kit/kit.web.ts"
import { type AgeGateOptions, fieldDate, fromFieldDate } from "./age-gate.logic.ts"
import * as views from "./age-gate.view.ts"

/** The browser's date field, empty until the learner types. Its placeholder shows the order their region uses. */
export const AgeGate = <M>(h: Html.H<M>, o: AgeGateOptions<M>) =>
  views.AgeGate(
    webKit(h),
    o,
    DateField(h, {
      key: `${o.key}:birth`,
      label: "Date of birth",
      value: fieldDate(o.value),
      error: o.state._tag === "Asking" ? o.state.problem : undefined,
      onCommit: (date) => o.onType(fromFieldDate(date))
    })
  )
