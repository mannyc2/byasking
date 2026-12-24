/**
 * Socratic tutor design tokens, v0.4. The single source of truth: `css.ts`
 * turns these into CSS custom properties for the web, and `native/theme.ts`
 * into React Native styles for iOS. Primitives read only those.
 *
 * Four rules shape the values (sources in DECISIONS.md):
 *
 * 1. The ground is a light stone, what stands on it is white, and one
 *    ultramarine says "press me" (decision 35). The other bright hues are
 *    kept for signals, because a cue helps learning when it is rare and marks
 *    what matters (signaling meta-analysis, Schneider et al. 2018).
 * 2. Reading surfaces are light by default, the stage included. Dark text on
 *    a light ground reads faster for most people (Piepenbrock et al. 2013).
 *    Dark is a theme the learner can pick.
 * 3. Signal hues start from the Okabe and Ito palette, chosen to stay apart
 *    under the common kinds of colour blindness, and every signal also has
 *    a form (underline, ring, strike, fill, dash), so none rests on hue.
 * 4. A course has a cover, in one of eight pigments. A pigment fills the
 *    cover and nothing else: never words, a control or the stage.
 */

/** Neutral roles. Primitives use these names, never raw values. */
export interface Neutrals {
  /** The page. */
  readonly ground: string
  /** A raised panel: the stage, an input, a popover. */
  readonly surface: string
  /** A recessed area: code, a selected row. */
  readonly sunken: string
  /** Hairlines between things. */
  readonly line: string
  /** Control outlines and the stronger rules. 3:1 on ground, surface and sunken, so a control's edge can be seen (WCAG 1.4.11). */
  readonly lineStrong: string
  readonly text: string
  /** Secondary text: explanations, the tutor's earlier turns. */
  readonly textQuiet: string
  /** Metadata: dates, counts, levels. Still passes AA on ground and surface. */
  readonly textMuted: string
  /** Words the text clock hasn't reached yet. Not text to read, so no AA. */
  readonly textWaiting: string
  /** What can be pressed, and how far a level has come: ultramarine (decision 35), which no signal uses but the learner's own. */
  readonly action: string
  readonly onAction: string
  /**
   * The confirm button of an action that can't be undone, and nothing else
   * (decision 16). Vermillion, from the conflict hue's darkest shade.
   */
  readonly danger: string
  readonly onDanger: string
  /** A deep ink surface with paper-coloured text (decision 17). */
  readonly inverse: string
  readonly onInverse: string
  readonly focus: string
  /** Laid over the page behind a dialog or a sheet. Dark in both themes, so the page steps back. */
  readonly scrim: string
}

/** One signal hue: a fill to sit behind text, a line for strokes, and a text shade. */
export interface Hue {
  readonly fill: string
  readonly line: string
  readonly text: string
}

/**
 * The signal set. `link1`–`link3` code the things a scene is about, so the
 * same hue joins a phrase in the tutor's words to its part of the picture
 * (colour coding, Ozcelik et al. 2009). A scene uses three at most. The
 * other four are states, the same on every surface.
 */
export interface Signals {
  readonly link1: Hue // blue
  readonly link2: Hue // orange
  readonly link3: Hue // reddish purple
  /** Agreement, a premise accepted: drawn as a solid ring. */
  readonly agree: Hue // bluish green
  /** Conflict, a premise given up: drawn as a strike. */
  readonly conflict: Hue // vermillion
  /** "Look here": drawn as a highlighter fill. */
  readonly attention: Hue // yellow
  /** The learner's own selection or answer: drawn dashed, in the action's ultramarine. */
  readonly own: Hue
}

export interface Theme {
  readonly name: "light" | "dark"
  readonly neutral: Neutrals
  readonly signal: Signals
}

/** A light stone page, white for what stands on it, and a deeper stone for wells, so the three read as layers without a shadow. */
export const light: Theme = {
  name: "light",
  neutral: {
    ground: "#F3F2EE",
    surface: "#FFFFFF",
    sunken: "#EAE9E3",
    line: "#E2E0D9",
    lineStrong: "#7D7B75",
    text: "#14161F",
    textQuiet: "#454A5A",
    textMuted: "#5D6272",
    textWaiting: "#B4B3AF",
    action: "#2B43C6",
    onAction: "#FFFFFF",
    danger: "#B0350D",
    onDanger: "#FFFFFF",
    inverse: "#161A28",
    onInverse: "#F6F5F1",
    focus: "#1769E0",
    scrim: "#14161F73"
  },
  // Each hue keeps its Okabe–Ito family. The warm three differ in lightness as well as hue, so ochre, vermilion and
  // gold stay apart for a reader who can't tell red from green (Machado 2009 simulation, in the test of the palette).
  signal: {
    link1: { fill: "#D0E9F8", line: "#0077B6", text: "#00527F" },
    link2: { fill: "#FCE5B6", line: "#AB6C00", text: "#7A4D00" },
    link3: { fill: "#F3DAEE", line: "#8F3A80", text: "#742A68" },
    agree: { fill: "#CBF0E1", line: "#00805E", text: "#005F46" },
    conflict: { fill: "#FDD8C9", line: "#B8360B", text: "#942A07" },
    attention: { fill: "#FBEF8A", line: "#8F8200", text: "#645A00" },
    own: { fill: "#E4E8FB", line: "#2B43C6", text: "#2B43C6" }
  }
}

/** Blue-black ground, a lifted slate surface, and a pale ultramarine for what can be pressed. */
export const dark: Theme = {
  name: "dark",
  neutral: {
    ground: "#0F1119",
    surface: "#1A1D29",
    sunken: "#0A0C12",
    line: "#2B2F40",
    lineStrong: "#737A93",
    text: "#F1F2F7",
    textQuiet: "#C0C5D5",
    textMuted: "#979DB2",
    textWaiting: "#50566B",
    action: "#B3C3FF",
    onAction: "#10131F",
    danger: "#F7A07A",
    onDanger: "#10131F",
    inverse: "#EDEFF6",
    onInverse: "#10131F",
    focus: "#6CB8FF",
    scrim: "#05060BB3"
  },
  signal: {
    link1: { fill: "#0F3853", line: "#45B4EE", text: "#93D2F7" },
    link2: { fill: "#402D0B", line: "#F5AE1E", text: "#F8CB74" },
    link3: { fill: "#3B1F3B", line: "#CF85C1", text: "#E9B4DF" },
    agree: { fill: "#0E3D33", line: "#3FDCB0", text: "#86E9CB" },
    conflict: { fill: "#452012", line: "#EC7046", text: "#FBAA86" },
    attention: { fill: "#403B0D", line: "#F2DE5C", text: "#F6EB92" },
    own: { fill: "#262D4E", line: "#B3C3FF", text: "#B3C3FF" }
  }
}

export const themes = { light, dark } as const

/** One cover's colours: the field, the figure on it, and a shade between for where shapes overlap. */
export interface Pigment {
  readonly field: string
  readonly figure: string
  readonly between: string
}

/**
 * What course covers are printed in. Flat, and the same in both themes, as a book's cover is. They sit off the signal
 * hues on purpose, and none is ever the only thing that tells two courses apart: each cover has a figure too.
 */
export const pigments = {
  brick: { field: "#B4472E", figure: "#FBE9DF", between: "#DE8A68" },
  ochre: { field: "#B07410", figure: "#FFF3D6", between: "#E6B65C" },
  moss: { field: "#55702F", figure: "#EFF4DF", between: "#9DB870" },
  pine: { field: "#1E6655", figure: "#DEF3EA", between: "#66AE98" },
  lagoon: { field: "#186A80", figure: "#DDF1F5", between: "#62AFC2" },
  indigo: { field: "#3B4A8C", figure: "#E4E8FA", between: "#8794D6" },
  plum: { field: "#77396A", figure: "#F8E4F1", between: "#BE83AF" },
  rose: { field: "#B23A5B", figure: "#FDE5EB", between: "#E0899F" }
} as const satisfies Record<string, Pigment>
export type PigmentName = keyof typeof pigments

/**
 * Two faces and a mono. Source Serif 4 is a voice: the tutor's words and the
 * texts it cites, and nothing else, so serif always means "read this".
 * Atkinson Hyperlegible Next is the app, headings included, drawn so that
 * look-alike letters stay apart; its mono is for code. Legibility is the only
 * thing type research asks of us: a hard-to-read face adds effort and no
 * memory benefit (Beege et al. 2021; Taylor et al. 2020).
 */
export const family = {
  reading: "Source Serif 4",
  ui: "Atkinson Hyperlegible Next",
  code: "Atkinson Hyperlegible Mono"
} as const
export type Face = keyof typeof family

/** The faces as CSS font stacks. iOS bundles the fonts, so it uses `family` alone. */
export const font = {
  reading: `'${family.reading}', 'Iowan Old Style', Georgia, serif`,
  ui: `'${family.ui}', ui-sans-serif, system-ui, sans-serif`,
  code: `'${family.code}', ui-monospace, 'SF Mono', Menlo, monospace`
} as const satisfies Record<Face, string>

/**
 * Type roles, each [size px, line-height, weight, face]. Few sizes on
 * purpose: one for reading, two for the app, one small, and four headings.
 * `display` is for the one line a page is about, once a page at most.
 */
export const type = {
  reading: [20, 1.6, 400, "reading"],
  body: [16, 1.5, 400, "ui"],
  label: [15, 1.4, 600, "ui"],
  small: [14, 1.45, 400, "ui"],
  code: [15, 1.6, 400, "code"],
  display: [44, 1.05, 700, "ui"],
  title: [32, 1.12, 700, "ui"],
  heading: [22, 1.25, 700, "ui"],
  subheading: [18, 1.35, 700, "ui"]
} as const satisfies Record<string, readonly [number, number, 400 | 500 | 600 | 700, Face]>

export type TypeRole = keyof typeof type

/** Letter spacing for the headings, in ems: a large size set at the default spacing looks loose. */
export const tracking = {
  display: -0.035,
  title: -0.028,
  heading: -0.018,
  subheading: -0.01
} as const satisfies Partial<Record<TypeRole, number>>

/** 4 px steps. `space[3]` is 12 px. Primitives take these keys for gap and padding. */
export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const
export type Space = keyof typeof space

/** `1` is a tag or a key, `2` a control, `3` a panel. Each is wide enough that the one inside it sits concentric. */
export const radius = { 0: 0, 1: 6, 2: 12, 3: 20 } as const
export type Radius = keyof typeof radius

/**
 * How far a part steps back: one the tutor isn't pointing at, or a control that can't be used. A dimmed part is still
 * there to read, so its words keep 4.5:1 on every ground.
 */
export const opacity = { dimmed: 0.62, disabled: 0.45 } as const

/**
 * Ink at less than full strength, for shapes and hairlines that belong to
 * the words beside them: an empty step of a meter, the edge of a key, the
 * edge of a notice, and a chart's grid and bars.
 */
export const inkStrength = { grid: 0.08, empty: 0.12, key: 0.15, notice: 0.2, bar: 0.25 } as const
export type InkStrength = keyof typeof inkStrength

/** A colour at a strength from 0 to 1, as `#RRGGBBAA`. */
export const withAlpha = (hex: string, strength: number): string =>
  hex +
  Math.round(strength * 255)
    .toString(16)
    .toUpperCase()
    .padStart(2, "0")

/** A theme's ink at one strength. */
export const inkAt = (theme: Theme, strength: InkStrength): string =>
  withAlpha(theme.neutral.text, inkStrength[strength])

/**
 * How far a thing stands off the page, as CSS shadows, per theme. A panel is white on stone and needs almost none;
 * only what floats over other things casts a real shadow. `stage` is the one panel a session is about, and `inset` a
 * well. Dark has no light to cast, so its shadows are deeper. iOS draws its own.
 */
export const elevation = {
  light: {
    xs: "0 1px 2px #14161F0A",
    sm: "0 1px 2px #14161F0D, 0 2px 8px -2px #14161F14",
    md: "0 1px 2px #14161F0D, 0 10px 24px -10px #14161F2E",
    lg: "0 2px 8px #14161F12, 0 24px 56px -16px #14161F4D",
    stage: "0 1px 2px #14161F0A, 0 16px 40px -24px #14161F2E",
    inset: "inset 0 1px 2px #14161F0F"
  },
  dark: {
    xs: "0 1px 2px #00000059",
    sm: "0 1px 2px #00000059, 0 3px 8px -2px #00000073",
    md: "0 1px 2px #00000066, 0 10px 22px -8px #0000008C",
    lg: "0 2px 8px #00000073, 0 24px 56px -12px #000000A6",
    stage: "0 1px 2px #00000059, 0 16px 40px -20px #00000099",
    inset: "inset 0 1px 3px #00000059"
  }
} as const satisfies Record<Theme["name"], Record<string, string>>

/**
 * Motion. No overshoot. `quick` is a word arriving on the text
 * clock; `scene` is the stage changing. Reduced motion drops all of it.
 */
export const motion = {
  duration: { quick: 120, base: 200, reveal: 320, scene: 480 },
  ease: "cubic-bezier(0.2, 0, 0, 1)",
  /** The text clock's default pace, words per minute. */
  readingWpm: 250
} as const

export const layout = {
  /** The longest comfortable line for reading text, in ems. */
  measure: 36,
  pageMax: 1120,
  touchTarget: 44
} as const
