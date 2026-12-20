import { hasSignal, type NodeOptions, type SceneOptions, type Signal, signalHue } from "@tutor/design-system/options"
import type { ItemAction, ItemMenuOptions } from "../item-menu/item-menu.logic.ts"
import type { ScenePart } from "../session-shell/beat.logic.ts"

/**
 * - `focusing`: the caption points at something, so what it doesn't point at steps back.
 * - `answering`: the tutor waits for a part to be pressed, so all of them are at full strength.
 * - `replaying`: an earlier step, as it was. Nothing on it can be pressed.
 * - `held`: the session is open somewhere else. The picture is only to look at.
 */
export type StageState = "resting" | "focusing" | "answering" | "replaying" | "held"

/** The frame around the thing being worked on. */
export interface StageOptions extends SceneOptions {
  readonly state?: StageState
}

/** The stage's name and what can be done on it, for screen readers. */
export const stageWords = ({ label, state }: StageOptions): { readonly label: string; readonly hint?: string } => {
  if (state === "replaying") return { label: `${label}, at an earlier step` }
  return state === "answering" ? { label, hint: "Press a part of it to answer" } : { label }
}

/** The menus of the parts. One is open at most. */
export interface StageMenu<M> {
  /** The id of the part whose menu is open. */
  readonly open: string | null
  readonly onToggle: (part: string, open: boolean) => M
  readonly onPick: (part: string, action: ItemAction) => M
}

/** What every kind of scene is told about the stage it's on. */
export interface StageContext<M> {
  readonly state?: StageState
  /** The part the learner pressed. */
  readonly selectedId?: string | undefined
  /** Pressing the same part again takes it back, which is `null`. Left out when a part is no answer. */
  readonly onPress?: ((part: string | null) => M) | undefined
  readonly menu?: StageMenu<M> | undefined
}

/** The learner's own is dashed and nothing else: a link's hue would fill it (decision 23). */
export const partSignal = ({ madeBy, signal }: Pick<ScenePart, "madeBy" | "signal">): Signal | undefined =>
  madeBy === "learner" ? { state: "own" } : signal

/** A part of the scene, ready to draw. */
export interface StagePart<M> {
  readonly id: string
  readonly node: NodeOptions<M>
  /** What's in the source has none. */
  readonly menu: ItemMenuOptions<M> | undefined
}

/** How the parts of one scene are drawn, given where the stage is. */
export interface StageView<M> {
  /** True when something else carries the signal, so this steps back. */
  readonly dims: (signal: Signal | undefined) => boolean
  readonly part: (part: ScenePart) => StagePart<M>
}

/** `key` is the scene's own, and `marked` is everything in it that could carry a signal. */
export const stageView = <M>(
  key: string,
  { menu, onPress, selectedId, state }: StageContext<M>,
  marked: ReadonlyArray<{ readonly signal?: Signal | undefined }>
): StageView<M> => {
  const focused = (state === "focusing" || state === "replaying") && hasSignal(marked)
  const still = state === "replaying" || state === "held"
  const dims = (signal: Signal | undefined) => focused && signalHue(signal) === undefined
  return {
    dims,
    part: (part) => {
      const { id, madeBy, name, text } = part
      const signal = partSignal(part)
      const selected = id === selectedId
      return {
        id,
        node: {
          label: text,
          signal,
          selected,
          dimmed: dims(signal) && !selected,
          ...(state === "answering" && onPress !== undefined ? { onPress: onPress(selected ? null : id) } : {})
        },
        menu:
          menu === undefined || still || madeBy === "source"
            ? undefined
            : {
                key: `${key}:menu:${id}`,
                name: name ?? text,
                made: madeBy,
                open: menu.open === id,
                onToggle: (open) => menu.onToggle(id, open),
                onPick: (action) => menu.onPick(id, action)
              }
      }
    }
  }
}
