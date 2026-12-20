/**
 * The fields that waited for the system's own controls, drawn with ours until
 * Swift modules land: a date typed in ISO order, a time on two wheels of
 * steps, a list that opens over the screen, a slider VoiceOver adjusts, and a
 * place for a file the system's document picker fills. The options are the
 * web's, with what a phone needs on top.
 */
import type { Native } from "@effect/ui-native"
import { Modal } from "@effect/ui-native/kit/Modal"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import { SafeArea } from "@effect/ui-native/kit/SafeArea"
import { SFSymbol } from "@effect/ui-native/kit/SFSymbol"
import { DateTime, Option } from "effect"
import type * as Entry from "../options/entry.ts"
import { fractionOf, labelSide } from "../options/plot.ts"
import { layout, opacity, radius, space } from "../tokens.ts"
import { Pressable } from "./action.ts"
import { FieldFrame, inputHint, inputLook } from "./field.ts"
import { glyph } from "./icon.ts"
import { Text } from "./text.ts"
import { color, kitHelper, pressedStyle, textStyle } from "./theme.ts"

type Step = 1 | -1
type Style = Native.ViewStyle
const tap = layout.touchTarget
const row: Style = { flexDirection: "row", alignItems: "center" }
const square: Style = { ...row, width: tap, minHeight: tap, justifyContent: "center" }
const cover: Style = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }
const dim = (disabled: boolean): Style => ({ opacity: disabled ? opacity.disabled : 1 })
const hidden = { accessibilityElementsHidden: true } as const
const symbol = <M>(h: Native.Tags<M>, name: string, size: number, tint: Native.Color) =>
  SFSymbol(kitHelper(h), { props: { name, size, weight: "semibold", tint } })
const percent = (fraction: number): `${number}%` => `${Math.round(Math.min(1, Math.max(0, fraction)) * 1000) / 10}%`

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/** A typed date: the day it names, at midnight UTC; `null` when it's empty; `undefined` when it names no day. */
export const readDate = (typed: string): DateTime.Utc | null | undefined => {
  const text = typed.trim()
  const parts = ISO_DATE.exec(text)
  if (parts === null) return text === "" ? null : undefined
  const day = DateTime.make(Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])))
  // The 30th of February rolls on to March, so a day that comes back different was never one.
  return Option.isSome(day) && DateTime.formatIsoDateUtc(day.value) === text ? day.value : undefined
}

const DATE_HINT = "Year, month and day, as 2010-04-30"
const dateKeys = { keyboardType: "numbers-and-punctuation", returnKeyType: "done", autoCorrect: false } as const

/** The year, month and day as one field. It sends when editing ends, and only a whole day or nothing. */
export const DateField = <M>(h: Native.Tags<M>, o: Entry.DateFieldOptions<M>) => {
  const commit = ({ value }: { readonly value: string }) => {
    const day = readDate(value)
    return day === undefined ? undefined : o.onCommit(day)
  }
  const named = { accessibilityLabel: o.label, accessibilityHint: inputHint(o) ?? DATE_HINT, maxLength: 10 }
  const input = h.input
    // Uncontrolled, so a half-typed date stays as typed; a new value replaces it.
    .prop("defaultValue", o.value === null ? "" : DateTime.formatIsoDateUtc(o.value))
    .props({ ...dateKeys, ...named, editable: o.disabled !== true })
    .props({ placeholder: "YYYY-MM-DD", placeholderTextColor: color.textMuted })
    .on("endEditing", commit)
    .on("submit", commit)
  return FieldFrame(h, o, input.style({ ...inputLook(o), fontVariant: ["tabular-nums"] }))
}

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/
const FIVE = 5
/** What a cleared time starts from when it's set again. */
export const FIRST_TIME = "09:00"
const two = (n: number) => String(n).padStart(2, "0")
const wrap = (n: number, size: number) => ((n % size) + size) % size

/** "08:30" as minutes after midnight, or `undefined` when it isn't a time. */
export const readTime = (text: string): number | undefined => {
  const parts = TIME.exec(text)
  return parts === null ? undefined : Number(parts[1]) * 60 + Number(parts[2])
}

/** The hour, or the minutes to the next five, turned on or back as a wheel turns: 23 goes on to 00. */
export const stepTime = (value: string | null, part: "hour" | "minute", by: Step): string => {
  const now = readTime(value ?? FIRST_TIME) ?? 0
  const [hour, minute] = [Math.floor(now / 60), now % 60]
  const next = (by > 0 ? Math.floor(minute / FIVE) + 1 : Math.ceil(minute / FIVE) - 1) * FIVE
  return part === "hour" ? `${two(wrap(hour + by, 24))}:${two(minute)}` : `${two(hour)}:${two(wrap(next, 60))}`
}

/** VoiceOver's swipe up and down, which an adjustable control answers a step at a time. */
const adjustActions = [{ name: "increment" }, { name: "decrement" }]
const actionStep: Partial<Record<string, Step>> = { increment: 1, decrement: -1 }
type Value = NonNullable<Native.ViewProps["accessibilityValue"]>

/** A view VoiceOver adjusts, saying its value's words. */
const Adjustable = <M>(h: Native.Tags<M>, label: string, value: Value, disabled: boolean, onStep: (by: Step) => M) =>
  h.view
    .props({ role: "slider", accessible: true, accessibilityLabel: label, accessibilityValue: value })
    .props({ accessibilityActions: adjustActions, accessibilityState: { disabled } })
    .on("accessibilityAction", ({ actionName }) => {
      const by = actionStep[actionName]
      return disabled || by === undefined ? undefined : onStep(by)
    })

/** A − or a + for a finger. VoiceOver adjusts the value itself, so it skips these. */
const StepButton = <M>(h: Native.Tags<M>, by: Step, onPress: M, disabled: boolean) =>
  KitPressable(h, { onPress, props: { disabled, pressedStyle } })
    .key(by > 0 ? "more" : "less")
    .props(hidden)
    .style(square)
    .children(symbol(h, by > 0 ? "plus" : "minus", 15, color.text))

const wheelLook: Style = { ...row, borderWidth: 1, borderColor: color.lineStrong, borderRadius: radius[2] }

/** A time of day on two wheels of steps, hours and five minutes. Each turn sends the whole time. */
export const TimeField = <M>(h: Native.Tags<M>, o: Entry.TimeFieldOptions<M>) => {
  const disabled = o.disabled === true
  const set = o.value !== null && readTime(o.value) !== undefined ? o.value : null
  const wheel = (part: "hour" | "minute", text: string) => {
    const onStep = (by: Step) => o.onCommit(stepTime(set, part, by))
    const shown = Text(h, { role: "subheading", numeric: true }).children(text)
    const value = Adjustable(h, `${o.label}, ${part}`, { text }, disabled, onStep).children(shown)
    const parts = [StepButton(h, -1, onStep(-1), disabled), value, StepButton(h, 1, onStep(1), disabled)]
    return h.view.key(part).style(wheelLook).children(parts)
  }
  const clear = { label: "Clear", size: "small", emphasis: "bare", disabled, onPress: o.onCommit(null) } as const
  const wheels =
    set === null
      ? Pressable(h, { label: `Set ${o.label.toLowerCase()}`, icon: "plus", disabled, onPress: o.onCommit(FIRST_TIME) })
      : [
          wheel("hour", set.slice(0, 2)),
          Text(h, { role: "subheading" }).key("colon").props(hidden).children(":"),
          wheel("minute", set.slice(3)),
          h.view.key("clear").children(Pressable(h, clear))
        ]
  return FieldFrame(h, o, h.view.style({ ...row, flexWrap: "wrap", gap: space[3], ...dim(disabled) }).children(wheels))
}

/** A long list, out of view until asked for. With `onToggle` it opens over the screen; without, it's drawn in place. */
export interface NativeSelectFieldOptions<M, V extends string> extends Entry.SelectFieldOptions<M, V> {
  readonly open?: boolean
  /** Picking sends `onPick` alone, so the caller's `onPick` closes the list too. */
  readonly onToggle?: (open: boolean) => M
}

const pickedLook: Style = { backgroundColor: color.sunken }
const choiceLook: Style = { borderBottomWidth: 1, borderBottomColor: color.line }
const choiceRow: Style = { ...row, justifyContent: "space-between", minHeight: 48, paddingHorizontal: space[3] }

const ChoiceRows = <M, V extends string>(h: Native.Tags<M>, o: NativeSelectFieldOptions<M, V>) =>
  h.view.props({ role: "radiogroup", accessibilityLabel: o.label }).children(
    o.choices.map(({ label, value }) => {
      const picked = value === o.value
      const named = { role: "radio", accessible: true, accessibilityLabel: label } as const
      return KitPressable(h, { onPress: o.onPick(value), props: { disabled: o.disabled ?? false, pressedStyle } })
        .key(value)
        .props({ ...named, accessibilityState: { checked: picked } })
        .style({ ...choiceRow, ...(picked ? pickedLook : choiceLook) })
        .children(Text(h, { role: picked ? "label" : "body" }).children(label), picked && glyph(h, "check", color.text))
    })
  )

const surface: Style = { backgroundColor: color.surface }
const windowLook: Style = { flexGrow: 1, justifyContent: "flex-end", backgroundColor: color.scrim }
const card: Style = { margin: space[3], padding: space[4], gap: space[2], borderRadius: radius[3], ...surface }

const ListSheet = <M, V extends string>(h: Native.Tags<M>, o: NativeSelectFieldOptions<M, V>, close: M) => {
  const sheetParts = [
    Text(h, { role: "small", tone: "muted" }).prop("role", "heading").children(o.label),
    h.scroll.style({ maxHeight: 420 }).children(ChoiceRows(h, o)),
    Pressable(h, { label: "Cancel", onPress: close })
  ]
  const backdrop = KitPressable(h, { onPress: close }).props(hidden).style(cover)
  const sheet = h.view.props({ accessibilityViewIsModal: true }).style(card).children(sheetParts)
  const window = h.view.style(windowLook).children(backdrop, SafeArea(kitHelper(h)).children(sheet))
  return Modal(kitHelper(h), { onRequestClose: close, transparent: true, animationType: "slide" }).children(window)
}

const badge: Style = { paddingHorizontal: space[2], paddingVertical: 2, borderRadius: radius[1], ...pickedLook }

export const SelectField = <M, V extends string>(h: Native.Tags<M>, o: NativeSelectFieldOptions<M, V>) => {
  if (o.onToggle === undefined) return FieldFrame(h, o, ChoiceRows(h, o))
  const current = o.choices.find(({ value }) => value === o.value)?.label ?? "None"
  const disabled = o.disabled ?? false
  const about = { accessibilityValue: { text: current }, accessibilityHint: inputHint(o) ?? "Opens the list" }
  const shown = h.view.style(badge).children(Text(h, { role: "label", nowrap: true }).children(current))
  const opener = KitPressable(h, { onPress: o.onToggle(true), props: { disabled, pressedStyle } })
    .props({ role: "button", accessible: true, accessibilityLabel: o.label, ...about })
    .props({ accessibilityState: { expanded: o.open === true, disabled } })
    .style({ ...inputLook(o), ...row, justifyContent: "space-between", gap: space[2] })
    .children(shown, glyph(h, "down", color.textQuiet, "small"))
  return FieldFrame(h, o, h.view.children(opener, o.open === true && ListSheet(h, o, o.onToggle(false))))
}

/** The value a step on or back, kept on the range and on its steps. */
export const stepSlider = (o: Pick<Entry.SliderOptions<unknown>, "value" | "min" | "max" | "step">, by: number) => {
  const next = Number((o.min + (Math.round((o.value - o.min) / o.step) + by) * o.step).toFixed(6))
  return Math.min(o.max, Math.max(o.min, next))
}

const line: Style = { height: 4, borderRadius: 2 }
const trackLook: Style = { flexGrow: 1, flexShrink: 1, minHeight: tap, justifyContent: "center" }
const thumb: Style = { position: "absolute", width: 22, height: 22, marginLeft: -11, borderRadius: 11, borderWidth: 2 }
const markAlign = { start: [0, "left"], center: [-32, "center"], end: [-64, "right"] } as const
const markLook: Native.TextStyle = { position: "absolute", width: 64 }
const marksLook: Style = { height: textStyle.small.lineHeight, marginHorizontal: tap }

/** A value on a range. VoiceOver adjusts it a step at a time and hears its words; a finger presses − and +, or a mark. */
export const Slider = <M>(h: Native.Tags<M>, o: Entry.SliderOptions<M>) => {
  const disabled = o.disabled === true
  const at = percent(fractionOf(o.value, o.min, o.max))
  const onStep = (by: Step) => o.onMove(stepSlider(o, by))
  const value = { min: o.min, max: o.max, now: o.value, text: o.words }
  const filled = h.view.style({ ...line, width: at, backgroundColor: color.action })
  const rail = h.view.style({ ...line, backgroundColor: color.line }).children(filled)
  const knob = h.view.style({ ...thumb, left: at, borderColor: color.action, backgroundColor: color.surface })
  const track = Adjustable(h, o.label, value, disabled, onStep).prop("accessibilityHint", inputHint(o))
  const slid = track.style(trackLook).children(rail, knob)
  // Each mark hangs under its value, inward near an edge. VoiceOver has the words, so it skips them.
  const mark = ({ at: to, label }: { readonly at: number; readonly label: string }, i: number) => {
    const [shift, textAlign] = markAlign[labelSide(fractionOf(to, o.min, o.max))]
    const place = { left: percent(fractionOf(to, o.min, o.max)), transform: [{ translateX: shift }], textAlign }
    const look = { ...markLook, ...place }
    return Text(h, { role: "small", tone: "muted", nowrap: true }).key(`${i}`).style(look).children(label)
  }
  const marks = o.marks !== undefined && h.view.props(hidden).style(marksLook).children(o.marks.map(mark))
  const steps = [StepButton(h, -1, onStep(-1), disabled), slid, StepButton(h, 1, onStep(1), disabled)]
  const words = Text(h, { role: "small", tone: "quiet", numeric: true }).props(hidden).children(o.words)
  const parts = [words, h.view.style(row).children(steps), marks]
  return FieldFrame(h, o, h.view.style({ gap: space[1], ...dim(disabled) }).children(parts))
}

/** What the system's document picker says of a file it hands over. `type` is its MIME type, or "" when unknown. */
export type PickedFile = { readonly name: string; readonly type: string; readonly bytes: number }

/** A file to read in. A phone has nothing to drop onto, so it's a button that opens the system's document picker. */
export interface NativeFileDropOptions<M, Picked extends PickedFile> extends Entry.FileDropOptions<M, Picked> {
  /** Opens the picker. What it picks goes through `pickedFiles`, which checks it. */
  readonly onChoose: M
  /** The file taken, with a way to let it go. */
  readonly chosen?: { readonly file: PickedFile; readonly onClear: M } | undefined
}

const takes = (file: PickedFile) => (accept: string) => {
  const wanted = accept.trim().toLowerCase()
  if (wanted.startsWith(".")) return file.name.toLowerCase().endsWith(wanted)
  return wanted.endsWith("/*") ? file.type.startsWith(wanted.slice(0, -1)) : file.type.toLowerCase() === wanted
}

type Limits = Pick<Entry.FileDropOptions<unknown, unknown>, "accept" | "maxMegabytes">
const MEGABYTE = 1024 * 1024
type Picking<M, P> = Limits & Pick<Entry.FileDropOptions<M, P>, "onPick" | "onReject">

/** What's wrong with what the picker gave: the same three things the web's drop finds. */
export const fileProblem = (o: Limits, files: ReadonlyArray<PickedFile>): Entry.FileProblem | undefined => {
  const [file, ...more] = files
  if (file === undefined) return undefined
  if (more.length > 0) return "too-many-files"
  if (o.accept !== undefined && o.accept.length > 0 && !o.accept.some(takes(file))) return "invalid-type"
  return o.maxMegabytes !== undefined && file.bytes > o.maxMegabytes * MEGABYTE ? "file-too-large" : undefined
}

/** The message for what the picker gave: `onPick` with the one file, `onReject` with its problem, nothing for none. */
export const pickedFiles = <M, P extends PickedFile>(o: Picking<M, P>, files: ReadonlyArray<P>) => {
  const problem = fileProblem(o, files)
  return problem !== undefined ? o.onReject(problem) : files[0] === undefined ? undefined : o.onPick(files[0])
}

const kindWord = (kind: string) => kind.replace(/^\.|^[^/]*\/(?!\*)|\/\*$/g, "").toUpperCase()

/** What a drop takes, in words: ".txt", "application/pdf" and 10 MB read "TXT, PDF, up to 10 MB". */
export const takesWords = (o: Limits): string | undefined => {
  const most = o.maxMegabytes === undefined ? [] : [`up to ${o.maxMegabytes} MB`]
  const words = [...(o.accept ?? []).map(kindWord), ...most]
  return words.length === 0 ? undefined : words.join(", ")
}

/** "340 KB" or "2.4 MB". */
export const sizeWords = (bytes: number): string =>
  bytes < MEGABYTE ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${Math.round((bytes / MEGABYTE) * 10) / 10} MB`

const Chosen = <M>(h: Native.Tags<M>, file: PickedFile, onClear: M, disabled: boolean) => {
  const size = sizeWords(file.bytes)
  const name = Text(h, { role: "label", nowrap: true }).children(file.name)
  const words = [name, Text(h, { role: "small", tone: "muted" }).children(size)]
  const label = `${file.name}, ${size}`
  const about = h.view.props({ accessible: true, accessibilityLabel: label }).style(grow).children(words)
  const remove = Pressable(h, { label: "Remove", size: "small", disabled, onPress: onClear })
  const parts = [symbol(h, "doc.text", 22, color.textQuiet), about, remove]
  return h.view.key("chosen").style(chosenLook).children(parts)
}

const grow: Style = { flexGrow: 1, flexShrink: 1 }
const chosenLook: Style = { ...row, gap: space[3] }
const frame: Style = { gap: space[3], padding: space[4], borderWidth: 1, borderRadius: radius[2], ...surface }

export const FileDrop = <M, P extends PickedFile>(h: Native.Tags<M>, o: NativeFileDropOptions<M, P>) => {
  const disabled = o.disabled === true
  const takes = takesWords(o)
  const named = { role: "button", accessible: true, accessibilityLabel: "Choose a file" } as const
  const choose = KitPressable(h, { onPress: o.onChoose, props: { disabled, pressedStyle } })
    .key("choose")
    .props({ ...named, accessibilityHint: inputHint(o) ?? takes, accessibilityState: { disabled } })
    .style({ ...inputLook(o), ...row, justifyContent: "center", gap: space[2] })
    .children(symbol(h, "doc.badge.plus", 17, color.text), Text(h, { role: "label" }).children("Choose a file"))
  const limits = takes !== undefined && Text(h, { role: "small", tone: "muted" }).children(takes)
  const promptWords = [Text(h, { tone: "quiet" }).children(o.prompt), limits]
  const prompt = h.view.key("prompt").style({ gap: space[1] }).children(promptWords)
  const edge = o.error === undefined ? color.lineStrong : color.text
  const look: Style = { ...frame, borderStyle: o.chosen === undefined ? "dashed" : "solid", borderColor: edge }
  const shown = o.chosen === undefined ? [prompt, choose] : Chosen(h, o.chosen.file, o.chosen.onClear, disabled)
  return FieldFrame(h, o, h.view.style({ ...look, ...dim(disabled) }).children(shown))
}
