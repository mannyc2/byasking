import type { MenuOptions } from "@tutor/design-system/options"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"

/** The ways to steer the tutor without writing to it, by the words the tutor's own instructions use. */
export const Steer = Schema.Literals(["harder", "easier", "tell"])
export type Steer = typeof Steer.Type

export const steerWords: Record<Steer, string> = {
  harder: "Harder",
  easier: "Easier",
  tell: "Just tell me"
}

const icons = { harder: "rise", easier: "down", tell: "note" } as const

export const SteerEvent = UiSchema.TaggedEnum({
  ToggledSteer: { open: Schema.Boolean },
  /** The menu is done once something is picked, so close it too. The tutor's next caption answers it. */
  PickedSteer: { steer: Steer }
})
export type SteerEvent = typeof SteerEvent.Type

export interface SteerMenuOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly open: boolean
  readonly onEmit: (event: SteerEvent) => M
}

export const steerMenu = <M>({ key, onEmit, open }: SteerMenuOptions<M>): MenuOptions<M, Steer> => ({
  key,
  label: "Steer the tutor",
  open,
  trigger: { icon: "steer", emphasis: "bare" },
  items: Steer.literals.map((value) => ({
    value,
    label: steerWords[value],
    icon: icons[value]
  })),
  onToggle: (next) => onEmit(SteerEvent.ToggledSteer({ open: next })),
  onPick: (steer) => onEmit(SteerEvent.PickedSteer({ steer }))
})
