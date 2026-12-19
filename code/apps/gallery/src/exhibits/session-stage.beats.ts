import type { Signal } from "@tutor/design-system/options"
import type { Phrase, Reading } from "@tutor/ui/logic"
import { Schema } from "effect"

export interface Premise {
  readonly id: string
  readonly label: string
}

export const PREMISES: ReadonlyArray<Premise> = [
  { id: "p1", label: "You either know what you seek or you do not." },
  { id: "p2", label: "If you know it, you need not inquire." },
  { id: "p3", label: "If you do not, you cannot recognise it when you find it." }
]

export const CONCLUSION = "So inquiry is impossible."

export const ReadingId = Schema.Literals(["half", "knowing", "not"])
export type ReadingId = typeof ReadingId.Type

/** What the tutor may take the learner's example for. */
export const READINGS: ReadonlyArray<Reading> = [
  { value: "half", words: "half knowing" },
  { value: "knowing", words: "knowing" },
  { value: "not", words: "not knowing" }
]

/** The learner's example, as the stage shows it under each reading. */
export const EXAMPLES: Record<ReadingId, string> = {
  half: "Half knowing: the word on the tip of your tongue.",
  knowing: "Knowing: you know the word, you just cannot say it yet.",
  not: "Not knowing: the word is gone until you find it."
}

/** A variant's value as a reading. */
export const toReading = (v: string): ReadingId => (v === "knowing" || v === "not" ? v : "half")

export interface SessionBeat {
  readonly id: string
  readonly label: string
  readonly summary: string
  readonly says: ReadonlyArray<Phrase>
  readonly ask?: string | undefined
  readonly p1?: Signal | undefined
  readonly half: boolean
  readonly conclusion?: Signal | undefined
}

const FIRST_BEAT: SessionBeat = {
  id: "beat-1",
  label: "Beat 1",
  summary: "Argument laid out without signals yet.",
  says: ["Meno says inquiry is impossible. Here is his argument."],
  half: false
}

export const SESSION_BEATS: ReadonlyArray<SessionBeat> = [
  FIRST_BEAT,
  {
    id: "beat-2",
    label: "Beat 2",
    summary: "First link hue ties caption words to the first premise.",
    says: [
      "It rests on ",
      { text: "the first premise", signal: { link: "link1" } },
      ": you either know a thing or you do not."
    ],
    p1: { link: "link1" },
    half: false
  },
  {
    id: "beat-3",
    label: "Beat 3",
    summary: "Learner example joins the map as a dashed own node.",
    says: [
      "You said a word can be on the tip of your tongue. That is ",
      { text: "half knowing", signal: { state: "own" } },
      "."
    ],
    p1: { link: "link1" },
    half: true
  },
  {
    id: "beat-4",
    label: "Beat 4",
    summary: "Conflict strike hits premise one; attention fills the conclusion.",
    says: [
      "So if half knowing is possible, ",
      { text: "the first premise is false", signal: { link: "link1", state: "conflict" } },
      ", and ",
      { text: "the conclusion", signal: { state: "attention" } },
      " no longer follows."
    ],
    p1: { link: "link1", state: "conflict" },
    half: true,
    conclusion: { state: "attention" }
  },
  {
    id: "beat-5",
    label: "Beat 5",
    summary: "Socratic question opens the stage for pressing a premise or typing.",
    says: [
      "So if half knowing is possible, ",
      { text: "the first premise is false", signal: { link: "link1", state: "conflict" } },
      ", and ",
      { text: "the conclusion", signal: { state: "attention" } },
      " no longer follows."
    ],
    ask: "Which premise would Meno try to defend now?",
    p1: { link: "link1", state: "conflict" },
    half: true,
    conclusion: { state: "attention" }
  }
]

export const beatIndexOf = (stateId: string): number => {
  const index = SESSION_BEATS.findIndex((b) => b.id === stateId)
  return index >= 0 ? index : SESSION_BEATS.length - 1
}

export const beatByState = (stateId: string): SessionBeat => SESSION_BEATS[beatIndexOf(stateId)] ?? FIRST_BEAT

export const derivePremiseSignal = (
  beat: SessionBeat,
  premiseId: string,
  reading: ReadingId,
  pressed: string | null
): Signal | undefined => {
  const breaksP1 = reading === "half"
  const base: Signal | undefined =
    premiseId === "p1" ? (beat.p1 === undefined ? undefined : breaksP1 ? beat.p1 : { link: "link1" }) : undefined
  return pressed === premiseId ? { ...base, state: "own" } : base
}
