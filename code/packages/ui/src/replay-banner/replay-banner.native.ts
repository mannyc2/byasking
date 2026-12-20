import type { Native } from "@effect/ui-native"
import { Band } from "@tutor/design-system/native"
import { replayBanner, type ReplayBannerOptions } from "./replay-banner.logic.ts"

export const ReplayBanner = <M>(h: Native.Tags<M>, o: ReplayBannerOptions<M>) => Band(h, replayBanner(o))
