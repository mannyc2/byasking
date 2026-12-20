/** Content that scrolls inside the page. */
export interface ScrollOptions {
  /** What's in it. The keyboard can stop here to scroll, so it needs a name. */
  readonly label: string
  readonly axis?: "down" | "across"
}

/**
 * A change only screen readers hear, when nothing they're on says it. Draw it
 * from the start, with no text: a region that arrives with its words is
 * often not read.
 */
export interface AnnounceOptions {
  readonly text: string
  /** Needed where a component draws more than one: on iOS each is a component of its own. */
  readonly key?: string
  /** Interrupts what's being read. For what can't wait, such as a lost connection. */
  readonly urgent?: boolean
}
