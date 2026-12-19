import { type Signal, type WordState, wordState } from "@tutor/design-system/options"

/** Part of what the tutor says. One with a signal names the thing on the stage that carries the same one. */
export type Phrase = string | { readonly text: string; readonly signal: Signal }

/** The tutor's words, on the stage under the picture they describe. */
export interface CaptionOptions {
  readonly says: ReadonlyArray<Phrase>
  /** `ask` is the question the tutor waits on. `earlier` is from a beat that's being replayed. */
  readonly voice?: "said" | "ask" | "earlier"
  /** How many words the text clock has let out. Left out, all of them. */
  readonly revealed?: number
}

const textOf = (phrase: Phrase) => (typeof phrase === "string" ? phrase : phrase.text)

/** The whole of it as one sentence, which is what screen readers hear from the start. */
export const captionText = ({ says }: CaptionOptions): string => says.map(textOf).join("")

export interface CaptionPart {
  /** Once the last of its words is out: a mark on words nobody has said yet would give them away. */
  readonly signal?: Signal
  /** Each with the space after it. */
  readonly words: ReadonlyArray<{ readonly text: string; readonly state: WordState }>
}

/** The phrases as words on the clock. A phrase can end inside a word, as before a comma, and that still counts once. */
export const captionParts = ({ revealed = Infinity, says }: CaptionOptions): ReadonlyArray<CaptionPart> => {
  let word = -1
  let inWord = false
  return says.map((phrase) => {
    const words = (textOf(phrase).match(/\S+\s*|\s+/g) ?? []).map((text) => {
      if (!inWord && text.trim() !== "") word++
      inWord = !/\s$/.test(text)
      return { text, state: wordState(word, revealed) }
    })
    const out = words.every(({ state }) => state !== "waiting")
    return { ...(typeof phrase === "string" || !out ? {} : { signal: phrase.signal }), words }
  })
}

/** True while there are words to come. */
export const isRevealing = (o: CaptionOptions): boolean =>
  o.revealed !== undefined && o.revealed < captionText(o).split(/\s+/).filter(Boolean).length
