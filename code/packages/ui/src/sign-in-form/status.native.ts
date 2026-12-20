import type { Native } from "@effect/ui-native"
import type { AnnounceOptions } from "@tutor/design-system/options"
import { Announce } from "@tutor/design-system/native"

/**
 * An `Announce` with a key of its own. On iOS it's a child component, and two without a key in one view crash
 * it, as a field's error brings one of its own. Each component here keys its status by its own key.
 */
export const Status = <M>(h: Native.Tags<M>, key: string, o: AnnounceOptions) => ({ ...Announce(h, o), key })
