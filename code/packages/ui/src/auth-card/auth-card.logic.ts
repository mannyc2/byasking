/**
 * The card every sign-in page is: what it's about, one heading, one line of words, then the page's own controls. It
 * looks the same from the first email to the last code, so a learner knows they're still in the same place.
 */
import type { IconName } from "@tutor/design-system/options"

export interface AuthCardOptions {
  /** What the page is about. Without one it opens with the app's own mark, as signing in does. */
  readonly icon?: IconName | undefined
  readonly title: string
  readonly lead?: string | undefined
}

export interface AuthCardSlots<Content> {
  /** Drawn in place of the icon, where one picture can't say it: an app, and what it's joining. */
  readonly mark?: Content
  /** Small words under the controls: the terms, another way in. */
  readonly foot?: Content
}
