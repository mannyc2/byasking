/** The checks behind a skill's level, with a way to change a grade or take one out. */
import { OpenTui } from "@effect/ui-opentui"
import { cannotManage } from "@tutor/client/api"
import { evidenceLogic, evidenceParts, NO_CHECKS } from "@tutor/client/evidence"
import { Stack } from "@tutor/design-system/tui"
import { CorrectGrade, EvidenceList } from "@tutor/ui/dashboard/tui"
import { EmptyState } from "@tutor/ui/tui"

const EvidenceLogic = evidenceLogic((error, what) =>
  cannotManage(error)
    ? `This terminal's sign-in can't do that. Grades are ${what} on the website.`
    : `The grade couldn't be ${what}. Try again.`
)

export const Evidence = OpenTui.component(EvidenceLogic).make({
  view: (h, model) => {
    const { empty, form, list } = evidenceParts(model, h.props, h.queries.history)
    return empty
      ? EmptyState(h, NO_CHECKS)
      : Stack(h, { gap: 4 }).children(EvidenceList(h, list), form !== undefined && CorrectGrade(h, form))
  }
})
