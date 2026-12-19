import { Schema } from "effect"

export type StageSignal = {
  readonly link?: "link1" | "link2" | "link3" | undefined
  readonly state?: "agree" | "conflict" | "attention" | "own" | undefined
}

export type CaptionPhrase = string | { readonly text: string; readonly signal: StageSignal }

export interface Premise {
  readonly id: string
  readonly short: string
  readonly label: string
}

export const PREMISES: ReadonlyArray<Premise> = [
  { id: "p1", short: "Premise 1", label: "You either know what you seek or you do not." },
  { id: "p2", short: "Premise 2", label: "If you know it, you need not inquire." },
  { id: "p3", short: "Premise 3", label: "If you do not, you cannot recognise it when you find it." }
]

export const CONCLUSION = "So inquiry is impossible."

export const ReadingId = Schema.Literals(["half", "knowing", "not"])
export type ReadingId = typeof ReadingId.Type

export interface ReadingOption {
  readonly id: ReadingId
  readonly label: string
  readonly nodeText: string
}

export const READINGS: ReadonlyArray<ReadingOption> = [
  { id: "half", label: "Half knowing", nodeText: "Half knowing: the word on the tip of your tongue." },
  { id: "knowing", label: "Knowing", nodeText: "Knowing: you know the word, you just cannot say it yet." },
  { id: "not", label: "Not knowing", nodeText: "Not knowing: the word is gone until you find it." }
]

export const readingOption = (id: ReadingId): ReadingOption =>
  READINGS.find((r) => r.id === id) ?? {
    id: "half",
    label: "Half knowing",
    nodeText: "Half knowing: the word on the tip of your tongue."
  }

/** A variant's value as a reading. */
export const toReading = (v: string): ReadingId => (v === "knowing" || v === "not" ? v : "half")

export interface SessionBeat {
  readonly id: string
  readonly label: string
  readonly summary: string
  readonly says: ReadonlyArray<CaptionPhrase>
  readonly ask?: string | undefined
  readonly p1?: StageSignal | undefined
  readonly half: boolean
  readonly conclusion?: StageSignal | undefined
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
): StageSignal | undefined => {
  const breaksP1 = reading === "half"
  const base: StageSignal | undefined =
    premiseId === "p1" ? (beat.p1 === undefined ? undefined : breaksP1 ? beat.p1 : { link: "link1" }) : undefined
  return pressed === premiseId ? { ...base, state: "own" } : base
}
