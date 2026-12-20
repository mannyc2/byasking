import type { ChoiceAnswerOptions, ChoiceAnswerState } from "../choice-answer/choice-answer.logic.ts"
import type { ErrorStateOptions } from "../page/page.logic.ts"
import type { ArtifactBlock, ArtifactBlocks } from "../session-shell/beat.logic.ts"
import type { StageContext } from "../stage/stage.logic.ts"

export type ArtifactState<M> =
  | { readonly _tag: "Loading" }
  | { readonly _tag: "Ready"; readonly artifact: ArtifactBlocks }
  /** The answers are sent, so they can't change. */
  | { readonly _tag: "Answered"; readonly artifact: ArtifactBlocks }
  | { readonly _tag: "Failed"; readonly onRetry?: M | undefined }

/** A picture the tutor put together from our own pieces. It can't hold HTML or a frame (decision 32). */
export interface ArtifactSceneOptions<M> extends StageContext<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** What it shows. It's known before the blocks are. */
  readonly label: string
  /** `inline` is for a frame inside a chat, where height is short. */
  readonly size: "inline" | "full"
  readonly artifact: ArtifactState<M>
  /** The learner's pick for each `Choice` block, by the block's id. */
  readonly answers: Readonly<Record<string, string>>
  readonly onAnswer: (block: string, value: string) => M
}

/** The height of a chart, and of what stands in for the whole while it loads. */
export const artifactHeights = {
  inline: { plot: 112, loading: 160 },
  full: { plot: 160, loading: 280 }
} as const satisfies Record<ArtifactSceneOptions<unknown>["size"], unknown>

const choiceState = (value: string | undefined, sent: boolean): ChoiceAnswerState =>
  value === undefined ? { _tag: "Idle" } : { _tag: sent ? "Submitted" : "Picked", value }

/** A question inside the artifact. An unanswered one can't be picked any more once the rest is sent. */
export const artifactChoice = <M>(
  { choices, id, prompt }: Extract<ArtifactBlock, { readonly _tag: "Choice" }>,
  { answers, artifact, key, onAnswer, state }: ArtifactSceneOptions<M>
): ChoiceAnswerOptions<M> => {
  const sent = artifact._tag === "Answered"
  const still = sent || state === "replaying" || state === "held"
  return {
    key: `${key}:${id}`,
    label: prompt,
    form: "list",
    choices: still ? choices.map((choice) => ({ ...choice, disabled: true })) : choices,
    state: choiceState(answers[id], sent),
    onPick: (value) => onAnswer(id, value)
  }
}

export const artifactFailed = <M>(onRetry: M | undefined): ErrorStateOptions<M> => ({
  cause: "failed",
  what: "this picture",
  ...(onRetry === undefined ? {} : { onRetry })
})
