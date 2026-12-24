/** The clipboard, for every Copy on the site. */
import { Context, Effect, Schema } from "effect"

/** The browser wouldn't let the page write to the clipboard. */
export class ClipboardRefused extends Schema.TaggedError<ClipboardRefused, { readonly brand: unique symbol }>()(
  "ClipboardRefused",
  {}
) {}

/** Where copied text goes. The browser's clipboard, unless a test gives another. */
export const Clipboard = Context.Reference<{ readonly write: (text: string) => Effect.Effect<void, ClipboardRefused> }>(
  "@tutor/web/services/clipboard/Clipboard",
  {
    defaultValue: () => ({
      write: (text) =>
        Effect.tryPromise({
          try: () => globalThis.navigator.clipboard.writeText(text),
          catch: () => new ClipboardRefused()
        })
    })
  }
)

export const copyText = (text: string) => Effect.flatMap(Clipboard, (clipboard) => clipboard.write(text))
