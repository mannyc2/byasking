import * as Native from "@effect/ui-native/Native"
import { LinePlot } from "@tutor/design-system/native"
import { kitHelper } from "@tutor/design-system/native/theme"
import { Schema } from "effect"
import { nativeKit } from "../kit/kit.native.ts"
import { ArtifactBlock } from "../session-shell/beat.logic.ts"
import type { ArtifactSceneOptions } from "./artifact-scene.logic.ts"
import * as views from "./artifact-scene.view.ts"

/** A line chart measures itself in a part that takes no key, so two on one screen each need a component around them. */
const ArtifactPlot = Native.component({
  name: "ArtifactPlot",
  props: Schema.Struct({ plot: ArtifactBlock.cases.LinePlot, height: Schema.Finite }),
  model: Schema.Null,
  message: Schema.Never
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => LinePlot(h, { ...h.props.plot, height: h.props.height })
})

export const ArtifactScene = <M>(h: Native.Tags<M>, o: ArtifactSceneOptions<M>) =>
  views.ArtifactScene(nativeKit(h), o, (plot, height) =>
    ArtifactPlot(kitHelper(h), { key: `${o.key}:${plot.id}`, props: { plot, height } })
  )
