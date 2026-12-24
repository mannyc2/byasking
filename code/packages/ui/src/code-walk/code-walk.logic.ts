import type { PressableOptions, Signal, TextFieldOptions, TokenKind } from "@tutor/design-system/options"
import type { CodeWalkLine, CodeWalkScene } from "../session-shell/beat.logic.ts"
import { type StageContext, type StagePart, stageView } from "../stage/stage.logic.ts"

/** Reading through code, or changing it as an answer. */
export type CodeWalkOptions<M> = StageContext<M> & {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly scene: CodeWalkScene
} & (
    | { readonly mode: "read" }
    | {
        readonly mode: "edit"
        /** The code as the learner has it. It starts as `codeText(scene)`. */
        readonly value: string
        readonly sending?: boolean
        /** Why it didn't send. The code stays. */
        readonly error?: string | undefined
        readonly onUpdate: (value: string) => M
        readonly onReset: M
        readonly onSubmit: M
      }
  )

export interface CodeLineView<M> {
  readonly number: number
  readonly tokens: ReadonlyArray<{ readonly kind: TokenKind; readonly text: string }>
  readonly signal: Signal | undefined
  readonly dimmed: boolean
  /** Set while a line is an answer. */
  readonly press: { readonly label: string; readonly onPress: M } | undefined
  readonly selected: boolean
}

const lineText = ({ tokens }: Pick<CodeWalkLine, "tokens">): string => tokens.map(({ text }) => text).join("")

/** The whole of it, as the learner starts editing it. */
export const codeText = ({ lines }: Pick<CodeWalkScene, "lines">): string => lines.map(lineText).join("\n")

/** The lines as drawn. A line is pressed by its number. */
export const codeLines = <M>(
  { firstLine, lines }: Pick<CodeWalkScene, "firstLine" | "lines">,
  stage: StageContext<M> = {}
): ReadonlyArray<CodeLineView<M>> => {
  const { dims } = stageView("", stage, lines)
  return lines.map((line, i) => {
    const number = firstLine + i
    const id = String(number)
    const selected = id === stage.selectedId
    const { onPress, state } = stage
    return {
      number,
      tokens: line.tokens,
      signal: line.signal,
      selected,
      dimmed: dims(line.signal) && !selected,
      press:
        state === "answering" && onPress !== undefined
          ? { label: `Line ${number}, ${lineText(line).trim() || "empty"}`, onPress: onPress(selected ? null : id) }
          : undefined
    }
  })
}

/** What the tutor says about the code, and the line it's about. */
export const codeNote = <M>({
  key,
  scene,
  ...stage
}: CodeWalkOptions<M>): { readonly about: string | undefined; readonly part: StagePart<M> } | undefined =>
  scene.note === undefined
    ? undefined
    : {
        about: scene.note.line === undefined ? undefined : `Line ${scene.note.line}`,
        part: stageView(key, stage, []).part(scene.note.part)
      }

/** The field and its buttons. There's nothing to send or undo until something changed. */
export const codeEditor = <M>(
  o: Extract<CodeWalkOptions<M>, { readonly mode: "edit" }>
): {
  readonly field: TextFieldOptions<M>
  readonly send: PressableOptions<M>
  readonly reset: PressableOptions<M> | undefined
} => {
  const changed = o.value !== codeText(o.scene)
  const sending = o.sending === true
  const ready = changed && !sending
  return {
    field: {
      key: `${o.key}:code`,
      label: "Your code",
      hideLabel: true,
      multiline: true,
      value: o.value,
      error: o.error,
      disabled: sending,
      onUpdate: o.onUpdate
    },
    send: {
      label: sending ? "Sending" : "Send",
      emphasis: ready ? "primary" : "plain",
      disabled: !ready,
      ...(ready ? { onPress: o.onSubmit } : {})
    },
    reset: ready ? { label: "Start over", emphasis: "bare", onPress: o.onReset } : undefined
  }
}
