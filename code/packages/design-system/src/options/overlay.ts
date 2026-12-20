import type { PressableOptions } from "./action.ts"

/**
 * What opens over the page. The page owns `open`, so a link can open one, and
 * closing is a request the page answers. Each has a title, which is also its
 * name for screen readers.
 */
export interface OverlayOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly open: boolean
  readonly title: string
  readonly onClose: M
}

/**
 * Something to settle before going on: a loss that can't be undone, or a key
 * shown only once. The page may leave it open when it asks to close. Anything
 * with Undo acts at once and shows a `Toast` instead.
 */
export interface DialogOptions<M> extends OverlayOptions<M> {
  /** Words under the title that screen readers hear with it: "You can't undo this." */
  readonly description?: string | undefined
  /**
   * While it's working on what was asked: Escape, a press outside and the
   * system's back gesture don't ask to close it (decision 31).
   */
  readonly locked?: boolean
  /**
   * The way out, drawn first among the actions, where focus starts
   * (decision 27), even when what's above it can take focus too.
   */
  readonly cancel?: PressableOptions<M>
}

export type SheetSize = "medium" | "large"

/** More about what's on the page: sources, a skill, the reader. Closing one can't be refused, since a swipe has already done it. */
export interface SheetOptions<M> extends OverlayOptions<M> {
  /** At the side of a wide window, with the page still in use. An iPhone has no room for that, so it gets the sheet. */
  readonly beside?: boolean
  /** Gives the sheet two heights to drag between. Left out, it's as tall as what's in it. */
  readonly sizes?: { readonly size: SheetSize; readonly onResize: (size: SheetSize) => M }
}

/** A closer look at one thing, beside the words that name it: a citation, or why the tutor said something. */
export interface PeekOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** The words that open it. */
  readonly label: string
  /** `chip` is a reference inside a sentence; `words` is a line of its own, such as "Why?". */
  readonly look?: "words" | "chip"
  readonly title: string
  readonly open: boolean
  /** Opens for a mouse that rests on it too. */
  readonly hover?: boolean
  readonly onToggle: (open: boolean) => M
}
