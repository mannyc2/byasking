/** The checks behind a skill's level, with a way to change a grade or take one out. */
import { LevelsLive } from "@tutor/client/courses"
import { evidenceLogic, evidenceParts, NO_CHECKS } from "@tutor/client/evidence"
import { Stack } from "@tutor/design-system/web"
import { CorrectGrade, EvidenceList } from "@tutor/ui/dashboard/web"
import { EmptyState } from "@tutor/ui/web"
import { Layer } from "effect"
import { Component } from "effect/ui"
import { Html } from "effect/ui/html"
import { ReadsLive } from "../live.ts"

const EvidenceLogic = evidenceLogic((_, what) => `The grade couldn't be ${what}. Try again.`)

export const Evidence = Html.component(EvidenceLogic)
  .make({
    view: (h, model) => {
      const { empty, form, list } = evidenceParts(model, h.props, h.queries.history)
      return empty
        ? EmptyState(h, NO_CHECKS)
        : Stack(h, { gap: 4 }).children(EvidenceList(h, list), form !== undefined && CorrectGrade(h, form))
    }
  })
  .pipe(Component.provide(LevelsLive.pipe(Layer.provideMerge(ReadsLive))))
