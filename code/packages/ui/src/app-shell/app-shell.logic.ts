/** What frames every signed-in screen: the places to go, the learner's courses, the page, and who is signed in. */
import type { NavOptions, NavOrientation } from "../nav/nav.logic.ts"
import type { PageLink } from "../page/page.logic.ts"

/**
 * `web` puts the nav and the courses down the side, `phone` puts the nav in a tab bar at the foot, and `session` hides
 * it all so the stage fills the screen.
 */
export type ShellLayout = "web" | "phone" | "session"

export type ShellState =
  /** The server hasn't said who this is yet. The frame is a signed-out visitor's, so no nav comes and goes. */
  | { readonly _tag: "Unknown" }
  | { readonly _tag: "SignedIn" }
  /** Nobody is signed in, so there's nowhere to go but in. */
  | { readonly _tag: "SignedOut"; readonly signIn: PageLink }
  /** Signed in, with no connection: the page shows what it last had. */
  | { readonly _tag: "Offline" }

export interface AppShellOptions<M> {
  readonly layout: ShellLayout
  readonly state: ShellState
  /** The places to go. Which way it runs follows the layout. */
  readonly nav: Omit<NavOptions<M>, "orientation">
  /** The learner's courses, one press away. Only a wide window has room for them; a phone has the Courses screen. */
  readonly courses?: Omit<NavOptions<M>, "orientation"> | undefined
}

/** The app's name, beside its mark. */
export const BRAND = "Socratic tutor"

/** The id of the page's main part, which the skip link goes to. */
export const MAIN_ID = "main"
export const SKIP_WORDS = "Skip to the page"
export const OFFLINE_WORDS = "You're offline."
export const OFFLINE_DETAIL = "What's here may be out of date, and changes wait until you're back."

/** What the shell draws around the page in each layout and state. */
export interface ShellParts {
  /** The app's name along the top and nothing else, for someone who isn't signed in as far as anyone knows. */
  readonly plain: boolean
  readonly nav: boolean
  /** Where the nav goes, when there is one. */
  readonly orientation: NavOrientation
  readonly status: boolean
  /** A link past the nav, for the keyboard. Only the web has one. */
  readonly skip: boolean
  readonly offline: boolean
  readonly signIn: PageLink | undefined
}

export const shellParts = <M>({ layout, state }: Pick<AppShellOptions<M>, "layout" | "state">): ShellParts => {
  const plain = state._tag === "SignedOut" || state._tag === "Unknown"
  const nav = layout !== "session" && !plain
  return {
    plain,
    nav,
    orientation: layout === "phone" ? "tabBar" : "vertical",
    status: nav,
    skip: nav && layout === "web",
    offline: state._tag === "Offline",
    signIn: state._tag === "SignedOut" ? state.signIn : undefined
  }
}
