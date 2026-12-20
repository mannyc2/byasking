import { Menu } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { steerMenu, type SteerMenuOptions } from "./steer-menu.logic.ts"

export const SteerMenu = <M>(h: Html.H<M>, o: SteerMenuOptions<M>) => Menu(h, steerMenu(o))
