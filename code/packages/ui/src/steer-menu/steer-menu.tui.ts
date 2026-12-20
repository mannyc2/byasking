import type { OpenTui } from "@effect/ui-opentui"
import type { Shortcut } from "@tutor/design-system/options"
import { Menu, Row, Shortcuts } from "@tutor/design-system/tui"
import { type Steer, SteerEvent, steerMenu, type SteerMenuOptions, steerWords } from "./steer-menu.logic.ts"

const keys: Record<Steer, string> = { harder: "h", easier: "e", tell: "j" }

/** Each way to steer, with the key that does it from anywhere in the session. */
export const steerKeys = <M>({ onEmit }: Pick<SteerMenuOptions<M>, "onEmit">): ReadonlyArray<Shortcut<M>> =>
  (["harder", "easier", "tell"] as const).map((steer) => ({
    key: keys[steer],
    label: steerWords[steer],
    onPress: onEmit(SteerEvent.PickedSteer({ steer }))
  }))

/** The menu, and its three keys, which work whether it's open or not. */
export const SteerMenu = <M>(h: OpenTui.Tags<M>, o: SteerMenuOptions<M>) =>
  Row(h, { align: "start" }).children(Menu(h, steerMenu(o)), Shortcuts(h, `${o.key}:keys`, steerKeys(o)))
