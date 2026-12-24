/** Who can learn from a course. Private and link only take effect at once; public asks first, then gets checked. */
import type {
  CheckboxOptions,
  Choice,
  CommandOptions,
  DialogOptions,
  IconName,
  PressableOptions
} from "@tutor/design-system/options"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"

export const Visibility = Schema.Literals(["private", "link", "public"])
export type Visibility = typeof Visibility.Type

export const visibilityWords = {
  private: "Private",
  link: "Link only",
  public: "Public"
} as const satisfies Record<Visibility, string>

export const ShareCourseState = UiSchema.TaggedEnum({
  Private: {},
  LinkOnly: {},
  /** Listed in Browse. */
  Public: {},
  /** A source's text is the learner's own upload, so they say whether they may share it. */
  NeedsRightsAnswer: {},
  Publishing: {},
  /** Sent in, and not listed yet. */
  Checking: {},
  /** `reason` is a sentence. */
  Rejected: { reason: Schema.String }
})
export type ShareCourseState = typeof ShareCourseState.Type

export interface ShareCourseOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly course: string
  readonly state: ShareCourseState
  /** The course's page, for anyone who has it. */
  readonly link: string
  /** True for a moment after a copy. */
  readonly copied: boolean
  /** Titles of the sources the learner uploaded. */
  readonly uploads: ReadonlyArray<string>
  readonly mayShare: boolean
  /** The question before it goes public is open. */
  readonly confirming: boolean
  /** Why it wasn't saved. */
  readonly error?: string | undefined
  readonly onPick: (visibility: Visibility) => M
  readonly onCopy: M
  readonly onRights: (mayShare: boolean) => M
  /** Open the question. */
  readonly onPublish: M
  readonly onConfirm: M
  readonly onClose: M
}

export const visibilityChoices: ReadonlyArray<Choice<Visibility>> = [
  { value: "private", label: visibilityWords.private, detail: "Only you", icon: "lock" },
  {
    value: "link",
    label: visibilityWords.link,
    detail: "Anyone with the link can learn from it. It isn't listed.",
    icon: "link"
  },
  { value: "public", label: visibilityWords.public, detail: "Listed in Browse after a check", icon: "globe" }
]

/** What's picked. Everything on the way to public counts as public. */
export const visibilityOf = (state: ShareCourseState): Visibility =>
  ShareCourseState.is("Private")(state) ? "private" : ShareCourseState.is("LinkOnly")(state) ? "link" : "public"

/** Where it is on the way to being listed, in words. */
export const shareWords = (state: ShareCourseState): string | undefined =>
  ShareCourseState.match(state, {
    Private: () => undefined,
    LinkOnly: () => undefined,
    Public: () => "It's listed in Browse.",
    NeedsRightsAnswer: () => undefined,
    Publishing: () => "Sending it in.",
    Checking: () => "It's being checked. Until it's listed, only people with the link can open it.",
    Rejected: ({ reason }) => `It wasn't listed. ${reason}`
  })

/** What leads those words. */
export const shareIcon = (state: ShareCourseState): IconName =>
  ShareCourseState.is("Rejected")(state) ? "notice" : ShareCourseState.is("Public")(state) ? "check" : "clock"

const named = (titles: ReadonlyArray<string>): string =>
  titles.length < 2 ? titles.join("") : `${titles.slice(0, -1).join(", ")} and ${titles.at(-1)}`

/** Asked only about uploads, and before either kind of sharing. Saying no still shares the rest of the course. */
export const rightsBox = <M>(o: ShareCourseOptions<M>): CheckboxOptions<M> | undefined =>
  o.uploads.length === 0 || ShareCourseState.is("Private")(o.state)
    ? undefined
    : {
        key: `${o.key}:rights`,
        label: `I have the right to share ${named(o.uploads)}`,
        detail: "Leave this off and learners see where it's cited, but not its text.",
        checked: o.mayShare,
        disabled: ShareCourseState.is("Publishing")(o.state),
        onToggle: o.onRights
      }

export const shareLink = <M>(o: ShareCourseOptions<M>): CommandOptions<M> | undefined =>
  ShareCourseState.is("Private")(o.state)
    ? undefined
    : { label: "The course's link", command: o.link, copied: o.copied, onCopy: o.onCopy }

/** The view's one primary button, there only while there's something to publish. */
export const publishButton = <M>({ onPublish, state }: ShareCourseOptions<M>): PressableOptions<M> | undefined => {
  if (ShareCourseState.is("NeedsRightsAnswer")(state)) {
    return { label: "Publish", emphasis: "primary", onPress: onPublish }
  }
  if (ShareCourseState.is("Publishing")(state)) {
    return { label: "Publishing", emphasis: "primary", disabled: true, onPress: onPublish }
  }
  return ShareCourseState.is("Rejected")(state)
    ? { label: "Publish again", emphasis: "primary", onPress: onPublish }
    : undefined
}

/** It can be taken back, so the button that does it isn't a `danger` one. */
export const publishDialog = <M>(
  o: ShareCourseOptions<M>
): {
  readonly dialog: DialogOptions<M>
  readonly body: string
  readonly actions: ReadonlyArray<PressableOptions<M>>
} => ({
  dialog: { key: `${o.key}:publish`, open: o.confirming, title: `Publish ${o.course}?`, onClose: o.onClose },
  body: "Anyone can find it in Browse and learn from it, once it's checked. You see how many do, and never their answers or levels. You can make it private again.",
  actions: [
    { label: "Cancel", onPress: o.onClose },
    { label: "Publish", emphasis: "primary", onPress: o.onConfirm }
  ]
})
