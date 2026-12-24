import type { Fact } from "@tutor/design-system/options"
import type { MetaItem } from "../meta/meta.logic.ts"

/** Which version of a text it is, and what may be done with it. */
export interface SourceDetails {
  readonly edition: string
  readonly translator?: string | undefined
  readonly licence?: string | undefined
}

export const sourceFacts = ({ edition, licence, translator }: SourceDetails): ReadonlyArray<Fact<string>> => [
  { label: "Edition", value: edition },
  ...(translator === undefined ? [] : [{ label: "Translator", value: translator }]),
  ...(licence === undefined ? [] : [{ label: "Licence", value: licence }])
]

/** The same on one line, under its title. */
export const sourceMeta = ({ edition, licence, translator }: SourceDetails): ReadonlyArray<MetaItem> => [
  { label: "Edition:", words: edition, icon: "courses" },
  ...(translator === undefined ? [] : [{ label: "Translated by", words: translator, icon: "user" as const }]),
  ...(licence === undefined ? [] : [{ label: "Licence:", words: licence, icon: "note" as const }])
]
