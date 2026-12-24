/**
 * A course's People tab: who else is learning it, and who can open it. Nobody is shown here unless they ask to be, under
 * a name they type, so it's also where a learner starts and stops being shown.
 */
import { type CourseLearner, CourseLearners } from "@tutor/core/capabilities/learners"
import { ApiClient, ApiFailed, asApiFailed } from "@tutor/core/client"
import { Pressable, Row, Span, Stack, Text, TextField } from "@tutor/design-system/web"
import { CourseId } from "@tutor/domain"
import { Avatar, DataList, EmptyState, Panel, Section } from "@tutor/ui/web"
import { Effect, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Query, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

/** Reading them also tells the server where the reader is now, if they're shown. */
export class GetCourseLearners extends Query.Service<GetCourseLearners>()("tutor/web/course/GetCourseLearners", {
  args: { courseId: CourseId },
  success: CourseLearners,
  error: ApiFailed,
  staleTime: "30 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      ApiClient,
      (client) =>
        ({ courseId }) =>
          asApiFailed(client.read.get_course_learners({ params: { courseId } }))
    )
  )
}

/** Shows the learner under a name, or with none, stops showing them. */
export class ShowOnCourse extends Command.Service<ShowOnCourse>()("tutor/web/course/ShowOnCourse", {
  args: { courseId: CourseId, name: Schema.NullOr(Schema.String) },
  success: CourseLearners,
  error: ApiFailed,
  mode: "switch",
  invalidates: ({ courseId }) => [GetCourseLearners.entry({ courseId })]
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      ApiClient,
      (client) =>
        ({ courseId, name }) =>
          asApiFailed(client.manage.show_on_course({ params: { courseId }, payload: { name } }))
    )
  )
}

export const LearnersLive = Layer.mergeAll(GetCourseLearners.layer, ShowOnCourse.layer).pipe(
  Layer.provide(ApiClient.layer)
)

/** What a learner is doing, in words: "On Validity", or that there's nothing left. */
export const doingWords = ({ skillId }: CourseLearner, skillName: (id: string) => string | undefined): string => {
  if (skillId === null) return "Has been through every skill"
  const name = skillName(skillId)
  return name === undefined ? "Learning it now" : `On ${name}`
}

/** How far they've got: "2 of 9 learned". */
export const learnedWords = ({ learned }: CourseLearner, skills: number): string => `${learned} of ${skills} learned`

export const NAME_LIMIT = 40
const NAME_HINT =
  "A first name or a nickname. Anyone who can open this course sees it, with the skill you're on and how many you've learned."

const openTo = { link: "Anyone with the link can open this course", public: "Anyone can find and start this course" }

const PeopleMessage = UiSchema.TaggedEnum({
  /** Opens the name field, or leaves it. */
  Asked: { open: Schema.Boolean },
  Typed: { name: Schema.String },
  PressedShow: {},
  PressedHide: {},
  Done: {},
  Failed: {},
  PressedShare: {}
})
type PeopleMessage = typeof PeopleMessage.Type
type H = Html.H<PeopleMessage>

const PeopleEvents = UiSchema.TaggedEnum({
  /** The owner wants to change who can open it. */
  Shared: {}
})

const PeopleModel = Schema.Struct({
  /** `null` while the name field is closed. */
  name: Schema.NullOr(Schema.String),
  sending: Schema.Boolean,
  failed: Schema.Boolean
})
type PeopleModel = typeof PeopleModel.Type

const send = (courseId: CourseId, name: string | null) =>
  ShowOnCourse.make({ courseId, name }).pipe(
    Command.match({ onSuccess: () => PeopleMessage.Done(), onFailure: () => PeopleMessage.Failed() })
  )

/** Everyone who asked to be seen, with how far each has got. */
const Learners = (
  h: H,
  learners: ReadonlyArray<CourseLearner>,
  skills: ReadonlyArray<{ readonly skillId: string; readonly name: string }>
) =>
  DataList(
    h,
    { label: "People learning this course" },
    learners.map((learner, i) => ({
      key: `${i}:${learner.name}`,
      lead: Avatar(h, { name: learner.name, size: "regular" }),
      title: learner.me ? `${learner.name} (you)` : learner.name,
      detail: doingWords(learner, (id) => skills.find(({ skillId }) => skillId === id)?.name),
      ends: [Span(h, { role: "small", tone: "quiet" }).children(learnedWords(learner, skills.length))],
      ...(learner.me
        ? { act: Pressable(h, { label: "Hide me", size: "small", onPress: PeopleMessage.PressedHide() }) }
        : {})
    }))
  )

/** Asking to be shown: one button, then a name, since a name shown to others is never filled in for them. */
const ShowMe = (h: H, { name, sending }: PeopleModel) =>
  name === null
    ? DataList(h, { label: "You" }, [
        {
          key: "you",
          title: "You aren't shown here",
          detail: "Pick a name, and others see how you're getting on too.",
          act: Pressable(h, {
            label: "Show me here",
            emphasis: "soft",
            size: "small",
            onPress: PeopleMessage.Asked({ open: true })
          })
        }
      ])
    : Panel(
        h,
        { label: "You" },
        Stack(h, { gap: 4 }).children(
          TextField(h, {
            key: "name",
            label: "Name to show",
            hint: NAME_HINT,
            value: name,
            onUpdate: (typed) => PeopleMessage.Typed({ name: typed.slice(0, NAME_LIMIT) }),
            onSubmit: () => (name.trim() === "" ? undefined : PeopleMessage.PressedShow())
          }),
          Row(h, { gap: 2, wrap: true }).children(
            Pressable(h, {
              label: sending ? "Saving" : "Show me",
              emphasis: "primary",
              disabled: sending || name.trim() === "",
              onPress: PeopleMessage.PressedShow()
            }),
            Pressable(h, { label: "Cancel", onPress: PeopleMessage.Asked({ open: false }) })
          )
        )
      )

/** Everything about a course that others see: who's learning it, the reader among them, and who can open it. */
export const People = Html.component({
  name: "CoursePeople",
  props: Schema.Struct({
    courseId: CourseId,
    skills: Schema.Array(Schema.Struct({ skillId: Schema.String, name: Schema.String }))
  }),
  model: PeopleModel,
  message: PeopleMessage,
  events: PeopleEvents,
  queries: { learners: { query: GetCourseLearners, args: ({ props }) => ({ courseId: props.courseId }) } }
})
  .make({
    init: () => ({ name: null, sending: false, failed: false }),
    update: {
      Asked: ($, { open }) => $.evolve({ name: open ? "" : null, failed: false }),
      Typed: ($, { name }) => $.evolve({ name }),
      PressedShow: ($) => {
        const name = $.model.name?.trim() ?? ""
        if (name === "" || $.model.sending) return $.model
        return $.evolve({ sending: true, failed: false }).run(send($.props.courseId, name))
      },
      PressedHide: ($) => $.evolve({ sending: true, failed: false }).run(send($.props.courseId, null)),
      Done: ($) => $.evolve({ name: null, sending: false }),
      Failed: ($) => $.evolve({ sending: false, failed: true }),
      PressedShare: ($) => $.emit(PeopleEvents.Shared())
    },
    view: (h, model) => {
      const read = h.queries.learners
      // The page only shows this once it has read them.
      if (!AsyncResult.isSuccess(read)) return h.div
      const { learners, mine, shownAs, visibility } = read.value
      if (visibility === "private") {
        return EmptyState(
          h,
          mine
            ? {
                icon: "lock",
                title: "Only you can open this course",
                body: "Share it, and the people learning it can show up here.",
                action: { label: "Share", emphasis: "primary", onPress: PeopleMessage.PressedShare() }
              }
            : {
                icon: "lock",
                title: "Only its owner can open this course now",
                body: "You can go on learning it, and nobody else can join."
              }
        )
      }
      return Stack(h, { gap: 8 }).children(
        Section(
          h,
          { title: "Who's learning this", detail: "Only people who chose to be seen are here." },
          Stack(h, { gap: 4 }).children(
            learners.length > 0 && Learners(h, learners, h.props.skills),
            shownAs === null && ShowMe(h, model),
            model.failed &&
              Text(h, { role: "small" })
                .attr("role", "alert")
                .children("That didn't save. Check the name has no links in it, and try again.")
          )
        ),
        mine &&
          Section(
            h,
            { title: "Who can open it" },
            DataList(h, { label: "Who can open it" }, [
              {
                key: "visibility",
                title: openTo[visibility],
                detail: "Each person learns on a copy of their own.",
                act: Pressable(h, {
                  label: "Share",
                  icon: "share",
                  emphasis: "soft",
                  size: "small",
                  onPress: PeopleMessage.PressedShare()
                })
              }
            ])
          )
      )
    }
  })
  .pipe(Component.provide(LearnersLive))
