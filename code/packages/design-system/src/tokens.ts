/**
 * Socratic tutor design tokens, v0.2. The single source of truth: `css.ts`
 * turns these into CSS custom properties for the web, and `native/theme.ts`
 * into React Native styles for iOS. Primitives read only those.
 *
 * Three rules shape the values (sources in DECISIONS.md):
 *
 * 1. The ground is warm stone paper and the chrome is cobalt ink: one quiet
 *    hue for what can be pressed, and none for the page. The bright hues are
 *    kept for signals, because a cue helps learning when it is rare and marks
 *    what matters (signaling meta-analysis, Schneider et al. 2018).
 * 2. Reading surfaces are light by default, the stage included. Dark text on
 *    a light ground reads faster for most people (Piepenbrock et al. 2013).
 *    Dark is a theme the learner can pick.
 * 3. Signal hues start from the Okabe and Ito palette, chosen to stay apart
 *    under the common kinds of colour blindness, and every signal also has
 *    a form (underline, ring, strike, fill, dash), so none rests on hue.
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
  /** Primary actions are cobalt ink (decision 34): dark enough to read as ink, and never a signal's hue. */
  readonly action: string
  readonly onAction: string
  /**
   * The confirm button of an action that can't be undone, and nothing else
   * (decision 16). Vermillion, from the conflict hue's darkest shade.
   */
  readonly danger: string
  readonly onDanger: string
  /** Toasts: a deep ink surface with paper-coloured text (decision 17). */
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
  /** The learner's own selection or answer: drawn dashed, in the action's cobalt ink. */
  readonly own: Hue
}

export interface Theme {
  readonly name: "light" | "dark"
  readonly neutral: Neutrals
  readonly signal: Signals
}

/**
 * Warm stone paper, a brighter folio for what stands on it, and a recessed
 * linen for wells, so the three read as layers before any shadow is drawn.
 * Ink is a deep slate-indigo, and what can be pressed is cobalt ink.
 */
export const light: Theme = {
  name: "light",
  neutral: {
    ground: "#F0EFE9",
    surface: "#FDFCFA",
    sunken: "#E7E5DE",
    line: "#D9D6CC",
    lineStrong: "#77756D",
    text: "#121826",
    textQuiet: "#3A4356",
    textMuted: "#555D6E",
    textWaiting: "#B3B3B0",
    action: "#1B3B6F",
    onAction: "#FCFBF8",
    danger: "#A6320C",
    onDanger: "#FCFBF8",
    inverse: "#141B2D",
    onInverse: "#F5F4EF",
    focus: "#0D63C9",
    scrim: "#12182666"
  },
  // Each hue keeps its Okabe–Ito family. The warm three differ in lightness as well as hue, so ochre, vermilion and
  // gold stay apart for a reader who can't tell red from green (Machado 2009 simulation, in the test of the palette).
  signal: {
    link1: { fill: "#D3E5FA", line: "#0F6AD2", text: "#0A4D9E" },
    link2: { fill: "#FCE5B6", line: "#AB6C00", text: "#7A4D00" },
    link3: { fill: "#F3DAEE", line: "#8F3A80", text: "#742A68" },
    agree: { fill: "#C8EFE0", line: "#00805E", text: "#005F46" },
    conflict: { fill: "#FDD8C9", line: "#B8360B", text: "#942A07" },
    attention: { fill: "#FBEF8A", line: "#8F8200", text: "#645A00" },
    own: { fill: "#E0E6F0", line: "#1B3B6F", text: "#1B3B6F" }
  }
}

/** A midnight studio: blue-black ground, a lifted slate surface, and mist-blue ink for what can be pressed. */
export const dark: Theme = {
  name: "dark",
  neutral: {
    ground: "#0F141F",
    surface: "#171F2E",
    sunken: "#0B0F18",
    line: "#273247",
    lineStrong: "#6D7D99",
    text: "#EEF2F8",
    textQuiet: "#BBC6D8",
    textMuted: "#93A1B8",
    textWaiting: "#4A5670",
    action: "#DCE7F9",
    onAction: "#0F141F",
    danger: "#F7A07A",
    onDanger: "#0F141F",
    inverse: "#EAEFF7",
    onInverse: "#0F141F",
    focus: "#6CB8FF",
    scrim: "#05080FB3"
  },
  signal: {
    link1: { fill: "#12325A", line: "#4DAEF8", text: "#97CDFA" },
    link2: { fill: "#402D0B", line: "#F5AE1E", text: "#F8CB74" },
    link3: { fill: "#3B1F3B", line: "#CF85C1", text: "#E9B4DF" },
    agree: { fill: "#0E3D33", line: "#3FDCB0", text: "#86E9CB" },
    conflict: { fill: "#452012", line: "#EC7046", text: "#FBAA86" },
    attention: { fill: "#403B0D", line: "#F2DE5C", text: "#F6EB92" },
    own: { fill: "#25304A", line: "#DCE7F9", text: "#DCE7F9" }
  }
}

export const themes = { light, dark } as const

/**
 * Two faces and a mono. Source Serif 4 for reading (the tutor's words, the
 * texts it cites); Atkinson Hyperlegible Next for the app, drawn so that
 * look-alike letters stay apart; its mono for code. Legibility is the only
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
 * purpose: one for reading, two for the app, one small, three headings.
 */
export const type = {
  reading: [20, 1.6, 400, "reading"],
  body: [16, 1.5, 400, "ui"],
  label: [15, 1.4, 500, "ui"],
  small: [14, 1.45, 400, "ui"],
  code: [15, 1.6, 400, "code"],
  title: [34, 1.12, 600, "reading"],
  heading: [26, 1.2, 600, "reading"],
  subheading: [20, 1.3, 600, "reading"]
} as const satisfies Record<string, readonly [number, number, 400 | 500 | 600 | 700, Face]>

export type TypeRole = keyof typeof type

/** Letter spacing for the serif headings, in ems: a large size set at the default spacing looks loose. */
export const tracking = { title: -0.025, heading: -0.018, subheading: -0.01 } as const satisfies Partial<
  Record<TypeRole, number>
>

/** 4 px steps. `space[3]` is 12 px. Primitives take these keys for gap and padding. */
export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const
export type Space = keyof typeof space

/** Small radii: things look cut, not pillowy. A panel's corner is wider than a control's, so a control sits inside it. */
export const radius = { 0: 0, 1: 4, 2: 8, 3: 14 } as const
export type Radius = keyof typeof radius

/** How far a part steps back: one the tutor isn't pointing at, or a control that can't be used. */
export const opacity = { dimmed: 0.35, disabled: 0.45 } as const

/**
 * Ink at less than full strength, for shapes and hairlines that belong to
 * the words beside them: an empty step of a meter, the edge of a key, the
 * edge of a notice, and a chart's grid and bars.
 */
export const inkStrength = { grid: 0.08, empty: 0.12, key: 0.15, notice: 0.2, bar: 0.25 } as const
export type InkStrength = keyof typeof inkStrength

/** A theme's ink at one strength, as `#RRGGBBAA`. */
export const inkAt = (theme: Theme, strength: InkStrength): string =>
  theme.neutral.text +
  Math.round(inkStrength[strength] * 255)
    .toString(16)
    .toUpperCase()
    .padStart(2, "0")

/**
 * How far a thing stands off the page, as CSS shadows, per theme (decision 34). Paper casts a soft shadow tinted with
 * the ink, never a glow. `edge` is light catching a raised panel's top edge, `shine` the same on a filled button, and
 * `inset` a recessed well. Dark has no light to cast, so its shadows are deeper and its edges catch less. iOS draws
 * its own.
 */
export const elevation = {
  light: {
    xs: "0 1px 2px #12182612",
    sm: "0 1px 2px #1218260F, 0 2px 6px -1px #1218261F",
    md: "0 1px 2px #12182612, 0 8px 18px -6px #1218262E",
    lg: "0 2px 6px #12182614, 0 20px 48px -12px #1218264D",
    stage: "0 1px 2px #1218260F, 0 6px 16px -8px #12182624, 0 24px 56px -24px #12182642",
    inset: "inset 0 1px 2px #1218261A",
    edge: "inset 0 1px 0 #FFFFFFA6",
    shine: "inset 0 1px 0 #FFFFFF33"
  },
  dark: {
    xs: "0 1px 2px #00000066",
    sm: "0 1px 2px #00000059, 0 3px 8px -2px #00000073",
    md: "0 1px 2px #00000066, 0 10px 22px -8px #0000008C",
    lg: "0 2px 8px #00000073, 0 24px 56px -12px #000000A6",
    stage: "0 1px 2px #00000066, 0 10px 24px -10px #00000080, 0 30px 60px -30px #00000099",
    inset: "inset 0 1px 3px #00000073",
    edge: "inset 0 1px 0 #FFFFFF0D",
    shine: "inset 0 1px 0 #FFFFFF73"
  }
} as const satisfies Record<Theme["name"], Record<string, string>>
export type Elevation = keyof (typeof elevation)["light"]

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
