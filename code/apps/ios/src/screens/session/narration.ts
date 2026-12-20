/**
 * The narration bar over the phone's own player. `@tutor/ui`'s bar plays in silence on its own; this one takes the
 * app's `AudioPlayer` (the linked module, or a test's log), with a deck of its own so two bars never play over each
 * other.
 */
import type { Native } from "@effect/ui-native"
import { kitHelper } from "@tutor/design-system/native/theme"
import { deckLayer, type NarrationBarOptions, NarrationBarNoDeps } from "@tutor/ui/media/native"
import { Component } from "effect/ui"

export const NarrationBarComponent = Component.provide(NarrationBarNoDeps, deckLayer, { local: true })

export const NarrationBar = <M>(h: Native.Tags<M>, { key, onMove, ...props }: NarrationBarOptions<M>) =>
  NarrationBarComponent(kitHelper(h), { key, props, onEmit: { Moved: ({ clock }) => onMove?.(clock) } })
