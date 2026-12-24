/** How something went, in a sentence, beside what it's about: a form that wasn't saved, a link that was sent. */
import type { IconName } from "@tutor/design-system/options"

export interface StatusLineOptions {
  readonly words: string
  /** `problem` is read out at once. `news` waits for a pause. */
  readonly tone?: "problem" | "news"
  /** What leads it. A problem has its own. */
  readonly icon?: IconName
  /** Something else on the page reads the same words out. */
  readonly silent?: boolean
}

export const statusIcon = ({ icon, tone = "problem" }: StatusLineOptions): IconName =>
  icon ?? (tone === "problem" ? "notice" : "check")
