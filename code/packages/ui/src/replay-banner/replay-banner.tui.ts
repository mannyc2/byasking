import type { OpenTui } from "@effect/ui-opentui"
import { Band } from "@tutor/design-system/tui"
import { replayBanner, type ReplayBannerOptions } from "./replay-banner.logic.ts"

export const ReplayBanner = <M>(h: OpenTui.Tags<M>, o: ReplayBannerOptions<M>) => Band(h, replayBanner(o))
