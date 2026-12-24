/** The shared reads and writes over this app's API client. Only HttpClient is left for the entry module. */
import * as Reads from "@tutor/client/reads"
import * as Settings from "@tutor/client/settings"
import { ApiClient } from "@tutor/core/client"
import { Layer } from "effect"

/** Every read the pages make. */
export const ReadsLive = Reads.ReadsLive.pipe(Layer.provideMerge(ApiClient.layer))

/** Every settings read and write. */
export const SettingsLive = Settings.SettingsLive.pipe(Layer.provideMerge(ReadsLive))
