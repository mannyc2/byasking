import type { Html } from "effect/ui/html"
import { type AvatarOptions, initials } from "./avatar.logic.ts"

export const Avatar = <M>(h: Html.H<M>, { name, size = "regular" }: AvatarOptions) =>
  h.span.class("c-avatar").attrs({ "data-size": size, "aria-hidden": "true" }).children(initials(name))
