import type { Native } from "@effect/ui-native"
import { Menu } from "@tutor/design-system/native"
import { steerMenu, type SteerMenuOptions } from "./steer-menu.logic.ts"

export const SteerMenu = <M>(h: Native.Tags<M>, o: SteerMenuOptions<M>) => Menu(h, steerMenu(o))
