/** The publish panel's view: who can open the course, what the new version changes, and how many are on it. */
import type { OwnerCounts, Visibility } from "@tutor/core/capabilities/catalogue"
import type { SourceView } from "@tutor/core/ports/CorpusSearch"
import { Checkbox, ChoiceGroup, Facts, Notice, Pressable, Row, Stack, Text, TextField } from "@tutor/design-system/web"
import type { SkillSeed } from "@tutor/domain"
import { Section } from "@tutor/ui/web"
import { AsyncResult } from "effect/reactivity"
import type { Html } from "effect/ui/html"
import { statusOf } from "../pages/parts.ts"
import type { CourseDetails } from "./api.ts"
import { lastShared, skillChanges, sourcesSince, visibilityChoices } from "./publishPanel.logic.ts"
import {
  CopyState,
  PublishMessage,
  type PublishModel,
  PublishState,
  publishFailureWords
} from "./publishPanel.model.ts"

type H = Html.H<PublishMessage>
type Read<A> = AsyncResult.AsyncResult<A, unknown>

const PRIVACY = "Learners' answers, levels and names stay private. You only ever see these totals."

export const countsView = (h: H, counts: Read<OwnerCounts>) =>
  Stack(h, { gap: 3 }).children(
    AsyncResult.match(counts, {
      onInitial: () => Text(h, { tone: "muted" }).attr("role", "status").children("Counting learners."),
      onFailure: () => Text(h, { tone: "quiet" }).children("No totals yet. They show once someone starts the course."),
      onSuccess: ({ value }) =>
        Facts(h, { layout: "columns" }, [
          { label: "Enrolled", value: String(value.enrolled) },
          { label: "Active this week", value: String(value.activeThisWeek) },
          { label: "Finished", value: String(value.finished) }
        ])
    }),
    Text(h, { tone: "quiet" }).children(PRIVACY)
  )

/** What the panel can say about the changes: none yet, the course was never shared, or each change. */
type Changes = "reading" | "never" | "unknown" | ReadonlyArray<string>

const changesOf = (skills: ReadonlyArray<SkillSeed>, reads: PublishReads): Changes => {
  const texts = AsyncResult.isSuccess(reads.sources) ? reads.sources.value.sources : []
  return AsyncResult.match(reads.details, {
    onInitial: (): Changes => "reading",
    onFailure: ({ cause }): Changes => (statusOf(cause) === 404 ? "never" : "unknown"),
    onSuccess: ({ value }): Changes => {
      const since = lastShared(value.versions)
      return since === null ? "never" : [...skillChanges(value.course.skills, skills), ...sourcesSince(texts, since)]
    }
  })
}

const changesView = (h: H, changes: Changes) =>
  Stack(h, { gap: 2 }).children(
    Text(h).children(
      "Publishing makes a new version, which never changes after. Learners on an earlier version keep theirs."
    ),
    changes === "reading"
      ? Text(h, { tone: "muted" }).attr("role", "status").children("Reading the version shared last.")
      : changes === "never"
        ? Text(h, { tone: "quiet" }).children("It hasn't been shared before, so learners get it as it is now.")
        : changes === "unknown"
          ? Text(h, { tone: "quiet" }).children(
              "The version shared last couldn't be read, so its changes aren't listed."
            )
          : changes.length === 0
            ? Text(h, { tone: "quiet" }).children("Nothing has changed since the version shared last.")
            : changes.map((line, i) => Text(h).key(`change-${i}`).children(line))
  )

const stateView = (h: H, state: PublishState) =>
  PublishState.match(state, {
    Idle: () => null,
    Publishing: () => Text(h, { tone: "quiet" }).attr("role", "status").children("Publishing."),
    Published: ({ version, visibility }) =>
      Notice(h, {
        text: `Version ${version} is shared.`,
        detail: visibilityChoices.find((choice) => choice.value === visibility)?.detail ?? ""
      }),
    Refused: ({ reason }) => Notice(h, { text: reason, detail: "Nothing was sent." }),
    Unavailable: () => Notice(h, { text: "This server can't publish courses yet." }),
    Failed: ({ status }) => Notice(h, { text: publishFailureWords(status) })
  })

const copyView = (h: H, copy: CopyState) =>
  CopyState.match(copy, {
    Idle: () => null,
    Copied: () => Text(h, { tone: "quiet" }).attr("role", "status").children("Link copied."),
    Failed: () => Text(h, { tone: "quiet" }).children("The browser didn't let the page copy it.")
  })

export interface PublishReads {
  readonly details: Read<CourseDetails>
  readonly counts: Read<OwnerCounts>
  readonly sources: Read<{ readonly sources: ReadonlyArray<SourceView> }>
}

export const publishView = (
  h: H,
  skills: ReadonlyArray<SkillSeed>,
  model: PublishModel,
  shown: Visibility | null,
  reads: PublishReads
) =>
  Stack(h, { gap: 8 }).children(
    Section(
      h,
      { title: "Who can open it" },
      Stack(h, { gap: 4 }).children(
        ChoiceGroup(h, {
          key: "visibility",
          label: "Shared as",
          value: shown,
          choices: visibilityChoices,
          onPick: (value) => PublishMessage.PickedVisibility({ value })
        }),
        Checkbox(h, {
          key: "rights",
          label: "I may share every text in this course",
          detail:
            "Needed before it goes public. Add only texts in the public domain or under a licence that allows it.",
          checked: model.rights,
          onToggle: (checked) => PublishMessage.ToggledRights({ checked })
        }),
        TextField(h, {
          key: "summary",
          label: "What changed",
          hint: "Learners already on the course read this.",
          multiline: true,
          value: model.summary,
          onUpdate: (value) => PublishMessage.TypedSummary({ value })
        })
      )
    ),
    Section(h, { title: "What this version changes" }, changesView(h, changesOf(skills, reads))),
    Stack(h, { gap: 3 }).children(
      Row(h, { gap: 2, wrap: true }).children(
        Pressable(h, {
          label: "Publish",
          emphasis: "primary",
          disabled: model.state._tag === "Publishing",
          onPress: PublishMessage.PressedPublish()
        }),
        (shown === "link" || shown === "public") &&
          Pressable(h, { label: "Copy link", icon: "copy", onPress: PublishMessage.PressedCopy() })
      ),
      stateView(h, model.state),
      copyView(h, model.copy)
    ),
    Section(h, { title: "Learners" }, countsView(h, reads.counts))
  )
