/**
 * A key that does something. One table binds the keys and fills the list of
 * shortcuts, so the two can't disagree.
 */
export interface Shortcut<M> {
  /** As the keyboard names it: "z", "?", "ArrowRight". */
  readonly key: string
  /** Held with Command on a Mac, and Control elsewhere. */
  readonly mod?: boolean
  readonly label: string
  readonly onPress: M
  /** Works while the learner is typing too. Only for keys that don't type anything. */
  readonly whileTyping?: boolean
}
