import { Schema } from "effect"
import type { SkillId } from "@tutor/domain"
import { BeatDraft } from "@tutor/domain/beat"

/** A beat as it is written down: plain strings for ids, decoded and checked when it is indexed. */
type Draft = typeof BeatDraft.Encoded

/** What a saved beat shows: the stage scene's kind, as the stage names it. */
export const BeatKind = Schema.Literals(["ArgumentMap", "Timeline", "CodeWalk", "Diagram", "ArtifactBlocks", "Passage"])
export type BeatKind = typeof BeatKind.Type

/** One sentence the tutor says, and the passage it leans on, as a citation writes it: `Meno 80d`. */
export interface Said {
  readonly text: string
  readonly cite?: string | undefined
}

/**
 * A beat as an author writes it for a course: sentences that say where they come from, one scene and one question. The
 * stage never shows `[[...]]`, so the citations travel beside the captions and are put back into the words only for
 * the check.
 */
export interface AuthoredBeat {
  readonly skillId: SkillId
  readonly title: string
  readonly says: ReadonlyArray<Said>
  readonly ask: Draft["ask"]
  readonly scene: Draft["scene"]
  readonly pinned?: boolean | undefined
}

/** The words `BeatCheck` reads: each sentence with its citation after it, a paragraph each. */
export const checkedWords = ({ ask, says }: Pick<AuthoredBeat, "says" | "ask">): string =>
  [...says, ...(ask === null ? [] : [{ text: ask.says.text }])]
    .map(({ cite, text }: Said) => (cite === undefined ? text : `${text} [[${cite}]]`))
    .join("\n\n")

/** The first words in quotation marks in a sentence, to show beside its citation. */
const quoted = (text: string): string | undefined => /[“"]([^”"]{3,400})[”"]/.exec(text)?.[1]

/** The ref a citation names, after its work: `80d` in `Meno 80d`. */
const placeOf = (cite: string): string => cite.slice(cite.lastIndexOf(" ") + 1)

/** The beat as the stage takes it. Each citation once, with the words quoted from it where a sentence quotes them. */
export const draftOf = (beat: AuthoredBeat): Draft => {
  const cited = new Map<string, string | undefined>()
  for (const { cite, text } of beat.says) {
    if (cite !== undefined && cited.get(cite) === undefined) cited.set(cite, quoted(text))
  }
  return {
    skillId: beat.skillId,
    title: beat.title,
    scene: beat.scene,
    captions: beat.says.map(({ text }) => ({ text })),
    ask: beat.ask,
    citations: Array.from(cited, ([cite, passage]) => ({
      label: placeOf(cite),
      title: cite,
      ...(passage === undefined ? {} : { passage })
    }))
  }
}

/** What a saved beat's payload holds: its kind, the words its citations were checked in, and the beat itself. */
export const SavedBeatPayload = Schema.Struct({
  kind: BeatKind,
  words: Schema.String,
  draft: BeatDraft
})
export type SavedBeatPayload = typeof SavedBeatPayload.Type

const PayloadJson = Schema.toCodecJson(SavedBeatPayload)
export const encodePayload = Schema.encodeEffect(PayloadJson)
export const decodePayload = Schema.decodeUnknownEffect(PayloadJson)
export const decodeDraft = Schema.decodeUnknownEffect(BeatDraft)
