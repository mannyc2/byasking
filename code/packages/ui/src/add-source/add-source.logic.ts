/** Bringing a text into a course. The learner names it, and the tutor says which edition it would use. */
import type {
  Choice,
  IconName,
  MeterOptions,
  NoticeAction,
  PressableOptions,
  Step,
  StepListOptions,
  TextFieldOptions
} from "@tutor/design-system/options"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { IngestStep, ingestWords } from "../source-list/source-list.logic.ts"
import type { StatedGuessOptions } from "../stated-guess/stated-guess.logic.ts"

export const SourceInput = Schema.Literals(["search", "url", "upload"])
export type SourceInput = typeof SourceInput.Type

export const AddSourceState = UiSchema.TaggedEnum({
  Idle: {},
  Searching: {},
  /** The tutor has said which edition it would add. */
  Guessed: {},
  /** `progress` is from 0 to 1, over all the steps. */
  Ingesting: { step: IngestStep, progress: Schema.Finite },
  /** Another course already has this edition, so there was nothing to take in. */
  Reused: {},
  Ready: {},
  /** `reason` is a sentence. */
  Failed: { reason: Schema.String }
})
export type AddSourceState = typeof AddSourceState.Type

export interface AddSourceOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly state: AddSourceState
  readonly input: SourceInput
  readonly value: string
  /** What's being added, once that's known: "Meno". */
  readonly title?: string | undefined
  /** "I'll add" and an edition. Drawn while `Guessed`. */
  readonly guess?: Omit<StatedGuessOptions<M>, "key"> | undefined
  /** Why a file or an address can't be used. */
  readonly error?: string | undefined
  readonly onInput: (input: SourceInput) => M
  readonly onUpdate: (value: string) => M
  /** Look for what was typed. */
  readonly onFind: M
  readonly onAdd: M
  /** Back to the field, with its words still there. */
  readonly onAgain: M
  readonly onRetry: M
  readonly onDone: M
}

export const inputChoices: ReadonlyArray<Choice<SourceInput>> = [
  { value: "search", label: "Search", icon: "search" },
  { value: "url", label: "Address", icon: "globe" },
  { value: "upload", label: "File", icon: "note" }
]

/** The largest file the tutor takes, which both surfaces say before one is picked. */
export const MAX_MEGABYTES = 20
export const uploadPrompt = `A PDF or a text file, up to ${MAX_MEGABYTES} MB`
export const uploadTypes = ["application/pdf", "text/plain", ".md"] as const

const fields = {
  search: { label: "What should the tutor teach from?", placeholder: "Plato's Meno", kind: "search", find: "Find it" },
  url: { label: "The text's address", placeholder: "https://", kind: "url", find: "Look at it" }
} as const

/** The field and its button, for the two ways of adding that are typed. */
export const sourceField = <M>(
  o: AddSourceOptions<M>,
  input: Exclude<SourceInput, "upload">
): { readonly field: TextFieldOptions<M>; readonly find: PressableOptions<M> } => {
  const { find, kind, label, placeholder } = fields[input]
  const searching = AddSourceState.is("Searching")(o.state)
  const empty = o.value.trim() === ""
  return {
    field: {
      key: `${o.key}:${input}`,
      label,
      placeholder,
      kind,
      value: o.value,
      error: o.error,
      disabled: searching,
      onUpdate: o.onUpdate,
      onSubmit: () => (empty || searching ? undefined : o.onFind)
    },
    find: {
      label: searching ? "Looking" : find,
      emphasis: "primary",
      disabled: empty || searching,
      onPress: o.onFind
    }
  }
}

/** The steps as a list: what's done, what's going on and what's left. */
export const ingestList = (title: string, now: IngestStep): StepListOptions<never> => {
  const at = IngestStep.literals.indexOf(now)
  return {
    label: `Adding ${title}`,
    steps: IngestStep.literals.map((step, i): Step<never> => ({
      label: ingestWords[step],
      state: i < at ? "done" : i === at ? "current" : "later"
    }))
  }
}

export const ingestMeter = (title: string, progress: number): MeterOptions => ({
  label: `How much of ${title} is in`,
  value: progress,
  max: 1,
  size: "full",
  words: `${Math.round(progress * 100)}% done`
})

/** What the tutor found is headed by its title, or by that it was found. */
export const guessTitle = ({ title }: Pick<AddSourceOptions<unknown>, "title">): string => title ?? "Found it"

export const addingTitle = ({ title }: Pick<AddSourceOptions<unknown>, "title">): string =>
  `Adding ${title ?? "the text"}`

export const guessActions = <M>({ onAdd, onAgain }: AddSourceOptions<M>): ReadonlyArray<PressableOptions<M>> => [
  { label: "Add it", emphasis: "primary", onPress: onAdd },
  { label: "Look for another", emphasis: "bare", onPress: onAgain }
]

/** How it ended, and the one thing to do next. */
export interface SourceOutcome<M> {
  readonly icon: IconName
  readonly title: string
  readonly body: string
  readonly action: NoticeAction<M>
}

const named = ({ title }: Pick<AddSourceOptions<unknown>, "title">) => title ?? "The text"

export const sourceOutcome = <M>(o: AddSourceOptions<M>): SourceOutcome<M> | undefined => {
  const done: NoticeAction<M> = { label: "Done", emphasis: "primary", onPress: o.onDone }
  if (AddSourceState.is("Ready")(o.state)) {
    return {
      icon: "check",
      title: `${named(o)} is ready`,
      body: "The tutor can teach from it and cite it.",
      action: done
    }
  }
  if (AddSourceState.is("Reused")(o.state)) {
    return {
      icon: "check",
      title: `${named(o)} is ready`,
      body: "The tutor already had this edition, so there was nothing to wait for.",
      action: done
    }
  }
  return AddSourceState.is("Failed")(o.state)
    ? {
        icon: "notice",
        title: `${named(o)} wasn't added`,
        body: o.state.reason,
        action: { label: "Try again", onPress: o.onRetry }
      }
    : undefined
}

/** What screen readers hear as it goes. The guess and the steps say the rest when they're reached. */
export const addingWords = (o: AddSourceOptions<unknown>): string => {
  const outcome = sourceOutcome(o)
  if (outcome !== undefined) return `${outcome.title}. ${outcome.body}`
  return AddSourceState.match(o.state, {
    Idle: () => "",
    Searching: () => "Looking for it",
    Guessed: () => "The tutor found it",
    Ingesting: ({ step }) => ingestWords[step],
    Reused: () => "",
    Ready: () => "",
    Failed: () => ""
  })
}
