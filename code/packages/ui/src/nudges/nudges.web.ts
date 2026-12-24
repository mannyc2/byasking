import { TimeField } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { webKit } from "../kit/kit.web.ts"
import { type NudgesOptions, nudgeTime } from "./nudges.logic.ts"
import * as views from "./nudges.view.ts"

export const Nudges = <M>(h: Html.H<M>, o: NudgesOptions<M>) =>
  views.Nudges(webKit(h), o, h.div.class("c-settings-time").children(TimeField(h, nudgeTime(o))))
