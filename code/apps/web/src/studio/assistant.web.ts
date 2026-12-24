/**
 * The way to change a skill map by asking. The model answers in words, with the changes it would make. The page draws
 * those dashed on the map, and they're only saved once the owner applies them.
 */
import { MAX_AUTHOR_MESSAGE, MAX_EARLIER } from "@tutor/core/capabilities/authoring"
import { SkillMapChange, SkillMapView } from "@tutor/core/capabilities/skillMap"
import { ApiClient } from "@tutor/core/client"
import { NavLink, Pressable, Row, Stack, Text } from "@tutor/design-system/web"
import { AnswerBar, Panel } from "@tutor/ui/web"
import { Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../routes.ts"
import { ProposeMapChanges, SaveOutcome, SaveSkillMap } from "./api.ts"
import { changesInWords } from "./mapEdits.logic.ts"
import { mapFailureWords } from "./skillEditor.web.ts"

/** What became of the changes in an answer. `none` when it had none. */
const Fate = Schema.Literals(["none", "open", "applied", "dropped"])

const Said = Schema.Struct({
  by: Schema.Literals(["author", "assistant"]),
  text: Schema.String,
  /** The changes that came with it, each in words. */
  changes: Schema.Array(Schema.String),
  fate: Fate
})
type Said = typeof Said.Type

const Problem = Schema.Struct({
  words: Schema.String,
  /** Settings can put it right: a plan, or a key of one's own. */
  settings: Schema.Boolean
})
type Problem = typeof Problem.Type

const AssistantModel = Schema.Struct({
  talk: Schema.Array(Said),
  draft: Schema.String,
  asking: Schema.Boolean,
  /** The changes on the map that aren't saved. */
  proposed: Schema.Array(SkillMapChange),
  saving: Schema.Boolean,
  problem: Schema.NullOr(Problem)
})

const AssistantMessage = UiSchema.TaggedEnum({
  Typed: { value: Schema.String },
  /** Sends these words: what's typed, or one of the ideas under an empty talk. */
  Asked: { text: Schema.String },
  Answered: { say: Schema.String, changes: Schema.Array(SkillMapChange) },
  FailedAsk: { status: Schema.Int, reason: Schema.NullOr(Schema.String) },
  PressedApply: {},
  Ended: { outcome: SaveOutcome },
  PressedDiscard: {}
})
type AssistantMessage = typeof AssistantMessage.Type
type H = Html.H<AssistantMessage>

const AssistantEvents = UiSchema.TaggedEnum({
  /** What to draw on the map before it's saved. Empty once there's nothing left to decide. */
  Proposed: { changes: Schema.Array(SkillMapChange) },
  Saved: { map: SkillMapView }
})

const ideas = ["What is missing from this map?", "Split the biggest skill", "Add a skill that ties it all together"]
const firstIdeas = ["Suggest the first five skills", "Start from what a beginner needs"]

/** Why the assistant couldn't answer, and whether Settings can put it right. */
export const askProblem = (status: number, reason: string | null): Problem => {
  switch (reason) {
    case "NotEntitled":
      return { words: "The assistant needs a paid plan or your own Anthropic key.", settings: true }
    case "BudgetExhausted":
      return {
        words: "You've used this month's budget for our model. Add your own Anthropic key to go on now.",
        settings: true
      }
    case "ByoKeyRejected":
      return { words: "Your Anthropic key was refused. Replace it in Settings.", settings: true }
    default:
      return {
        words:
          status === 0 ? "The assistant couldn't be reached. Try again." : "The assistant gave no answer. Try again.",
        settings: false
      }
  }
}

const fateWords = { none: "", open: "Not saved yet", applied: "Applied", dropped: "Not applied" } as const

/** The talk so far as the model reads it: what it proposed and what became of that go with what it said. */
export const earlierOf = (talk: ReadonlyArray<Said>) =>
  talk.slice(-MAX_EARLIER).map(({ by, changes, fate, text }) => ({
    by,
    text: [text, ...(changes.length === 0 ? [] : [`${fateWords[fate]}: ${changes.join("; ")}.`])]
      .join("\n")
      .slice(0, MAX_AUTHOR_MESSAGE)
  }))

/** Whatever was still to decide has been decided. */
const settled = (talk: ReadonlyArray<Said>, fate: "applied" | "dropped"): ReadonlyArray<Said> =>
  talk.map((said) => (said.fate === "open" ? { ...said, fate } : said))

const Changes = (h: H, { changes, fate }: Said, saving: boolean) =>
  h.div.class("w-asked-changes").children(
    h.ul.children(changes.map((words, i) => h.li.key(`${i}`).children(words))),
    fate === "open"
      ? Row(h, { gap: 2 }).children(
          Pressable(h, {
            label: saving ? "Applying" : "Apply",
            emphasis: "primary",
            size: "small",
            disabled: saving,
            onPress: AssistantMessage.PressedApply()
          }),
          Pressable(h, {
            label: "Discard",
            size: "small",
            disabled: saving,
            onPress: AssistantMessage.PressedDiscard()
          })
        )
      : Text(h, { role: "small", tone: "quiet" }).children(fateWords[fate])
  )

const Line = (h: H, said: Said, saving: boolean) =>
  h.li
    .class("w-asked")
    .attr("data-by", said.by)
    .children(Text(h).children(said.text), said.changes.length > 0 && Changes(h, said, saving))

export const AssistantNoDeps = Html.component({
  name: "MapAssistant",
  props: Schema.Struct({ map: SkillMapView }),
  model: AssistantModel,
  message: AssistantMessage,
  events: AssistantEvents
}).make({
  init: () => ({ talk: [], draft: "", asking: false, proposed: [], saving: false, problem: null }),
  update: {
    Typed: ($, { value }) => $.evolve({ draft: value.slice(0, MAX_AUTHOR_MESSAGE) }),
    Asked: ($, { text }) => {
      const { asking, saving, talk } = $.model
      const message = text.trim()
      if (message === "" || asking || saving) return $.model
      const { courseId } = $.props.map
      const before = settled(talk, "dropped")
      return $.evolve({
        talk: [...before, { by: "author", text: message, changes: [], fate: "none" }],
        draft: "",
        asking: true,
        proposed: [],
        problem: null
      })
        .run(
          ProposeMapChanges.make({ courseId, message, earlier: earlierOf(before) }).pipe(
            Command.match({
              onSuccess: ({ changes, say }) => AssistantMessage.Answered({ say, changes }),
              onFailure: ({ reason, status }) => AssistantMessage.FailedAsk({ status, reason: reason ?? null })
            })
          )
        )
        .emit(AssistantEvents.Proposed({ changes: [] }))
    },
    Answered: ($, { changes, say }) => {
      const words = changesInWords($.props.map.skills, changes)
      const fate = changes.length === 0 ? "none" : "open"
      return $.evolve({
        talk: [...$.model.talk, { by: "assistant", text: say, changes: words, fate }],
        asking: false,
        proposed: changes
      }).emit(AssistantEvents.Proposed({ changes }))
    },
    // The words go back in the box, so asking again takes one press.
    FailedAsk: ($, { reason, status }) => {
      const { draft, talk } = $.model
      return $.evolve({
        talk: talk.slice(0, -1),
        draft: draft === "" ? (talk.at(-1)?.text ?? "") : draft,
        asking: false,
        problem: askProblem(status, reason)
      })
    },
    PressedApply: ($) => {
      const { proposed, saving } = $.model
      if (proposed.length === 0 || saving) return $.model
      const { courseId, version } = $.props.map
      return $.evolve({ saving: true, problem: null }).run(
        SaveSkillMap.make({ courseId, version, edits: proposed }).pipe(
          Command.map((outcome) => AssistantMessage.Ended({ outcome }))
        )
      )
    },
    Ended: ($, { outcome }) => {
      const { proposed, talk } = $.model
      const saved = outcome.view === null ? [] : [AssistantEvents.Saved({ map: outcome.view })]
      const left = outcome._tag === "Saved" ? [] : proposed.slice(outcome.sent)
      const next = $.evolve({
        saving: false,
        talk: outcome._tag === "Saved" ? settled(talk, "applied") : talk,
        proposed: left,
        problem: outcome._tag === "Saved" ? null : { words: mapFailureWords(outcome.status), settings: false }
      })
      return next.emit(...saved, AssistantEvents.Proposed({ changes: left }))
    },
    PressedDiscard: ($) =>
      $.evolve({ talk: settled($.model.talk, "dropped"), proposed: [], problem: null }).emit(
        AssistantEvents.Proposed({ changes: [] })
      )
  },
  view: (h, model) => {
    const { asking, draft, problem, saving, talk } = model
    const starters = h.props.map.skills.length === 0 ? firstIdeas : ideas
    return Panel(
      h,
      { title: "Ask for a change" },
      Stack(h, { gap: 4 }).children(
        talk.length === 0 && !asking
          ? h.div.class("w-ask-ideas").children(
              starters.map((idea) =>
                Pressable(h, {
                  label: idea,
                  size: "small",
                  emphasis: "soft",
                  onPress: AssistantMessage.Asked({ text: idea })
                }).key(idea)
              )
            )
          : h.div.class("w-asked-scroll").children(
              h.div.children(
                h.ol
                  .class("w-asked-list")
                  .attrs({ role: "log", "aria-label": "What you asked and what came back" })
                  .children(talk.map((said, i) => Line(h, said, saving).key(`${i}`))),
                asking &&
                  Text(h, { tone: "quiet" }).class("w-asked-wait").attr("role", "status").children("Looking at the map")
              )
            ),
        problem !== null &&
          Row(h, { gap: 3, wrap: true }).children(
            Text(h, { role: "small" }).attr("role", "alert").children(problem.words),
            problem.settings &&
              NavLink(h, {
                label: "Open Settings",
                href: AppRoute.Settings.href({ search: { tab: "connections" } })
              })
          ),
        AnswerBar(h, {
          key: "ask",
          label: "What to change",
          placeholder: "Say what to add or change",
          value: draft,
          sending: asking,
          onUpdate: (value) => AssistantMessage.Typed({ value }),
          onSubmit: AssistantMessage.Asked({ text: draft })
        })
      )
    )
  }
})

export const Assistant = AssistantNoDeps.pipe(
  Component.provide(Layer.mergeAll(ProposeMapChanges.layer, SaveSkillMap.layer).pipe(Layer.provide(ApiClient.layer)))
)
