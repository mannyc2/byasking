import { Band } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { replayBanner, type ReplayBannerOptions } from "./replay-banner.logic.ts"

export const ReplayBanner = <M>(h: Html.H<M>, o: ReplayBannerOptions<M>) => Band(h, replayBanner(o))
