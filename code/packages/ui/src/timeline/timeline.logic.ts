import type { Axis, NodeOptions, Signal, TimeOptions } from "@tutor/design-system/options"
import type { DateTime } from "effect"
import type { ItemMenuOptions } from "../item-menu/item-menu.logic.ts"
import type { TimelineMoment, TimelineScene } from "../session-shell/beat.logic.ts"
import { partSignal, type StageContext, stageView } from "../stage/stage.logic.ts"

export interface TimelineOptions<M> extends StageContext<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly scene: TimelineScene
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
}

export interface TimelinePointView<M> {
  readonly id: string
  readonly when: string | TimeOptions
  readonly text: string
  readonly detail: string | undefined
  readonly signal: Signal | undefined
  readonly dimmed: boolean
  /** The words as a node, while the learner can press them or has. */
  readonly node: NodeOptions<M> | undefined
  readonly menu: ItemMenuOptions<M> | undefined
  /** The highlighted stretch runs from here to the next point. */
  readonly inRange: boolean
}

export interface TimelineView<M> {
  readonly label: string
  readonly axis: Axis
  readonly points: ReadonlyArray<TimelinePointView<M>>
  /** What the highlighted stretch is, as a sentence under the line. */
  readonly range: string | undefined
}

/** The highlighted stretch, in the same hue on the line and under its words. */
export const RANGE_SIGNAL: Signal = { state: "attention" }

const momentView = (when: TimelineMoment, now: DateTime.Zoned): string | TimeOptions =>
  "words" in when ? when.words : { at: when.at, now, form: when.form }

export const timeline = <M>({ key, now, scene, ...stage }: TimelineOptions<M>): TimelineView<M> => {
  const { axis, label, points, range } = scene
  const indexOf = (id: string | undefined) => points.findIndex((point) => point.id === id)
  const [start, end] = [indexOf(range?.from), indexOf(range?.to)]
  const ranged = start !== -1 && start < end
  const view = stageView(key, stage, [...points, ...(ranged ? [{ signal: RANGE_SIGNAL }] : [])])
  return {
    label,
    axis,
    range: ranged ? range?.text : undefined,
    points: points.map((point, i) => {
      const { menu, node } = view.part(point)
      // Both ends belong to the stretch, so neither steps back.
      const named = ranged && i >= start && i <= end
      const dimmed = node.dimmed === true && !named
      return {
        id: point.id,
        when: momentView(point.when, now),
        text: point.text,
        detail: point.detail,
        signal: partSignal(point),
        dimmed,
        // The dot carries the signal, so the words don't draw it twice.
        node:
          node.onPress === undefined && node.selected !== true
            ? undefined
            : { label: node.label, selected: node.selected ?? false, onPress: node.onPress },
        menu,
        inRange: ranged && i >= start && i < end
      }
    })
  }
}
