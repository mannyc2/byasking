import type { MenuOptions } from "@tutor/design-system/options"

export type AccountAction = "settings" | "sign-out"

/** Who is signed in, and the two things to do about it. Signing out can be done again, so nothing asks first. */
export interface AccountMenuOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** As the learner gave it: "Ada Lovelace". */
  readonly name: string
  readonly email: string
  readonly open: boolean
  readonly onToggle: (open: boolean) => M
  /** The menu is done once something is picked, so close it too. Settings is a page, so the page goes there. */
  readonly onPick: (action: AccountAction) => M
}

const actions: ReadonlyArray<{ readonly value: AccountAction; readonly label: string }> = [
  { value: "settings", label: "Settings" },
  { value: "sign-out", label: "Sign out" }
]

export const accountMenu = <M>(o: AccountMenuOptions<M>): MenuOptions<M, AccountAction> => ({
  key: o.key,
  label: "Your account",
  open: o.open,
  items: actions,
  onToggle: o.onToggle,
  onPick: o.onPick
})
