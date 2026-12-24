import type { Kit } from "../kit/kit.ts"
import { replayBanner, type ReplayBannerOptions } from "./replay-banner.logic.ts"

export const ReplayBanner = <M>(Ui: Kit<M>, o: ReplayBannerOptions<M>) => Ui.Band(replayBanner(o))
