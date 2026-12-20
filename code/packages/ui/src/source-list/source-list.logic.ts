import type { Fact, MeterOptions, PressableOptions } from "@tutor/design-system/options"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import type { ItemMenuOptions } from "../item-menu/item-menu.logic.ts"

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

/** What happens to a source before the tutor can cite it, in order. */
export const IngestStep = Schema.Literals(["reading", "splitting", "indexing"])
export type IngestStep = typeof IngestStep.Type

export const ingestWords = {
  reading: "Taking it in",
  splitting: "Splitting it into passages",
  indexing: "Making it searchable"
} as const satisfies Record<IngestStep, string>

export const SourceState = UiSchema.TaggedEnum({
  /** `progress` is from 0 to 1, over all the steps. */
  Ingesting: { step: IngestStep, progress: Schema.Finite },
  Ready: {},
  /** `reason` is a sentence. */
  Failed: { reason: Schema.String },
  /** The owner hasn't said they may share its text. */
  NotShared: {}
})
export type SourceState = typeof SourceState.Type

export interface SourceRow<M> extends SourceDetails {
  readonly key: string
  readonly title: string
  readonly state: SourceState
  /** For a source that failed. */
  readonly onRetry?: M | undefined
  /** For the course's owner. */
  readonly menu?: Pick<ItemMenuOptions<M>, "open" | "onToggle" | "onPick"> | undefined
}

export interface SourceListOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly loading?: boolean
  readonly sources: ReadonlyArray<SourceRow<M>>
}

/** What is said under a source's title. A ready one needs no words. */
export const sourceDetail = (state: SourceState): string | undefined =>
  SourceState.match(state, {
    Ingesting: () => undefined,
    Ready: () => undefined,
    Failed: ({ reason }) => `Not added. ${reason}`,
    NotShared: () => "You can see where it's cited, but not its text."
  })

export const sourceMeter = (
  title: string,
  { progress, step }: { readonly step: IngestStep; readonly progress: number }
): MeterOptions => ({ label: `Adding ${title}`, value: progress, max: 1, words: ingestWords[step] })

export const sourceRetry = <M>({ onRetry }: SourceRow<M>): PressableOptions<M> | undefined =>
  onRetry === undefined ? undefined : { label: "Try again", size: "small", onPress: onRetry }

export const sourceMenu = <M>(list: string, { key, menu, title }: SourceRow<M>): ItemMenuOptions<M> | undefined =>
  menu === undefined ? undefined : { key: `${list}:${key}:menu`, name: title, made: "learner", ...menu }

export const noSources = {
  title: "No sources yet",
  body: "Add a text and the tutor teaches from it, and cites it."
} as const
