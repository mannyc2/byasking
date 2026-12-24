import type { Kit } from "../kit/kit.ts"
import { steerMenu, type SteerMenuOptions } from "./steer-menu.logic.ts"

export const SteerMenu = <M>(Ui: Kit<M>, o: SteerMenuOptions<M>) => Ui.Menu(steerMenu(o))
