/** The checks behind a skill's level, with a way to change a grade or take one out. */
import { Native } from "@effect/ui-native"
import { cannotManage } from "@tutor/client/api"
import { LevelsLive } from "@tutor/client/courses"
import { evidenceLogic, evidenceParts, NO_CHECKS } from "@tutor/client/evidence"
import { ReadsLive } from "@tutor/client/reads"
import { Announce, Icon, Row, Stack, Text } from "@tutor/design-system/native"
import { CorrectGrade, EvidenceList } from "@tutor/ui/dashboard/native"
import { EmptyState } from "@tutor/ui/native"
import { Layer } from "effect"
import { Component } from "effect/ui"
import { felt, PlayHaptic } from "../../services/haptics.ts"
import { SIGN_IN_WITH_CODE } from "../parts.ts"

const EvidenceLogic = evidenceLogic((error, what) =>
  cannotManage(error)
    ? `Grades can't be ${what} with this phone's token. ${SIGN_IN_WITH_CODE}`
    : `The grade couldn't be ${what}. Try again.`
)

/**
 * Why the change didn't go through. The sheet closes on a failure and this
 * says why beside the check, since the form's own notice and its status line
 * would be two announcements at once; "Change this grade" opens the draft again.
 */
const GradeFailed = <M>(h: Native.Tags<M>, error: string) =>
  Row(h, { gap: 2, align: "start" }).children(
    Icon(h, { name: "notice" }),
    Text(h).style({ flexShrink: 1 }).children(error),
    Announce(h, { key: "grade-failed", text: error, urgent: true })
  )

export const Evidence = Native.component(EvidenceLogic)
  .make({
    update: {
      Removed: ($) => $.run(felt("success")),
      FailedRemove: ($) => $.run(felt("error")),
      Corrected: ($) => $.run(felt("success")),
      FailedCorrect: ($) => $.run(felt("error"))
    },
    view: (h, model) => {
      const { empty, form, list } = evidenceParts(model, h.props, h.queries.history)
      if (empty) return EmptyState(h, NO_CHECKS)
      const failed = form?.state._tag === "Failed" ? form.state.error : undefined
      return Stack(h, { gap: 4 }).children(
        EvidenceList(h, list),
        form !== undefined &&
          CorrectGrade(h, { ...form, form: "sheet", state: failed === undefined ? form.state : { _tag: "Idle" } }),
        failed !== undefined && GradeFailed(h, failed)
      )
    }
  })
  .pipe(Component.provide(Layer.merge(LevelsLive, PlayHaptic.layer).pipe(Layer.provideMerge(ReadsLive))))
