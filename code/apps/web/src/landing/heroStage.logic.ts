/**
 * What the landing page's first screen shows on its small stage: three things the tutor does that a chat box can't,
 * each one a press away. The Meno's diagonal with its words tied to the drawing, a code walk a step at a time, and an
 * argument whose premises the tutor reads. Everything here is pure; `heroStage.ts` draws it.
 */
import type { Signal } from "@tutor/design-system/options"
import { Schema } from "effect"

export const HeroMode = Schema.Literals(["geometry", "morph", "argument"])
export type HeroMode = typeof HeroMode.Type

export const HERO_MODES: ReadonlyArray<{ readonly value: HeroMode; readonly label: string }> = [
  { value: "geometry", label: "Geometry" },
  { value: "morph", label: "Code morph" },
  { value: "argument", label: "Argument map" }
]

/* Geometry */

/** A part of the drawing a phrase of the caption names. Pressing either lights both. */
export const GeometryPart = Schema.Literals(["diagonal", "tilted"])
export type GeometryPart = typeof GeometryPart.Type

export const GEOMETRY_SIGNALS: Readonly<Record<GeometryPart, Signal>> = {
  diagonal: { link: "link1" },
  tilted: { link: "link2" }
}

/** The caption, in runs: plain words, and words that name a part. */
export const GEOMETRY_CAPTION: ReadonlyArray<string | { readonly part: GeometryPart; readonly text: string }> = [
  "Draw a square on ",
  { part: "diagonal", text: "the first square's diagonal" },
  ", and count again: ",
  { part: "tilted", text: "the tilted square holds 8" },
  ", twice the 4 we started with."
]

/** What the drawing says, for a screen reader, with a part lit or none. */
export const geometryWords = (lit: GeometryPart | null) => {
  switch (lit) {
    case "diagonal":
      return "A square with sides of 2, its diagonal drawn across it"
    case "tilted":
      return "A tilted square on the diagonal, made of four half squares"
    case null:
      return "A square with sides of 2 inside a grid of 4 by 4, with a tilted square on its diagonal"
  }
}

/* Code morph */

export const MorphStep = Schema.Literals([1, 2, 3])
export type MorphStep = typeof MorphStep.Type
export const MORPH_STEPS: ReadonlyArray<MorphStep> = [1, 2, 3]

/** A line of the walk: its words as tokens, keywords set apart by weight alone (decision 20). */
export interface MorphLine {
  readonly tokens: ReadonlyArray<readonly ["keyword" | "name" | "plain" | "string", string]>
}

const kw = (text: string) => ["keyword", text] as const
const nm = (text: string) => ["name", text] as const
const pl = (text: string) => ["plain", text] as const

export const MORPH_LINES: ReadonlyArray<MorphLine> = [
  { tokens: [kw("const "), nm("side"), pl(" = 2")] },
  { tokens: [kw("const "), nm("area"), pl(" = side * side")] },
  { tokens: [kw("const "), nm("wanted"), pl(" = 2 * area")] },
  { tokens: [kw("const "), nm("guess"), pl(" = 2 * side")] },
  { tokens: [kw("const "), nm("diagonal"), pl(" = Math.hypot(side, side)")] },
  { tokens: [kw("return "), pl("diagonal * diagonal === wanted")] }
]

interface StepShow {
  /** Lines the step is about, by number, each with its signal. The rest step back. */
  readonly lines: ReadonlyMap<number, Signal>
  /** What the tutor asks or says at the step, in runs. */
  readonly caption: ReadonlyArray<string | { readonly text: string; readonly signal: Signal }>
}

export const morphStep = (step: MorphStep): StepShow => {
  switch (step) {
    case 1:
      return {
        lines: new Map<number, Signal>([
          [1, { link: "link1" }],
          [2, { link: "link1" }],
          [3, { state: "attention" }]
        ]),
        caption: [
          "A side of ",
          { text: "2", signal: { link: "link1" } },
          " holds 4. What side holds ",
          { text: "twice that", signal: { state: "attention" } },
          "?"
        ]
      }
    case 2:
      return {
        lines: new Map<number, Signal>([[4, { state: "own" }]]),
        caption: [
          "Your guess doubles ",
          { text: "the side", signal: { state: "own" } },
          ". Count its squares before you go on."
        ]
      }
    case 3:
      return {
        lines: new Map<number, Signal>([
          [5, { link: "link2" }],
          [6, { state: "agree" }]
        ]),
        caption: [
          "The ",
          { text: "diagonal", signal: { link: "link2" } },
          " squared is 8, ",
          { text: "the area wanted", signal: { state: "agree" } },
          "."
        ]
      }
  }
}

/* Argument map */

export const Premise = Schema.Literals(["know", "find"])
export type Premise = typeof Premise.Type

export const PREMISES: ReadonlyArray<{ readonly id: Premise; readonly label: string }> = [
  { id: "know", label: "If you know it, you need not seek it." },
  { id: "find", label: "If you don't, you won't know it when you find it." }
]

export const CONCLUSION = "So no one can learn anything new."

/** The tutor's reading of a premise once it's pressed: a question back, never a verdict. */
export const readingOf = (premise: Premise | null): string =>
  premise === "know"
    ? "Is knowing it the same as being able to say it? The boy knew the diagonal before he could name it."
    : premise === "find"
      ? "Did the boy know the diagonal when he found it? He hadn't been told, and still he saw it was right."
      : "Press a premise, and the tutor asks about it."
