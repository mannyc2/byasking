/**
 * Socratic tutor design tokens, v0.2. The single source of truth: `css.ts`
 * turns these into CSS custom properties for the web, and `native/theme.ts`
 * into React Native styles for iOS. Primitives read only those.
 *
 * Three rules shape the values (sources in DECISIONS.md):
 *
 * 1. The ground and the chrome are nearly colourless. Colour is kept for
 *    signals, because a cue helps learning when it is rare and marks what
 *    matters (signaling meta-analysis, Schneider et al. 2018).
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
  /** Primary actions are ink, so colour never means "press me". */
  readonly action: string
  readonly onAction: string
  /**
   * The confirm button of an action that can't be undone, and nothing else
   * (decision 16). Vermillion, from the conflict hue's darkest shade.
   */
  readonly danger: string
  readonly onDanger: string
  /** Toasts: an ink surface with ground-coloured text (decision 17). */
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
  /** The learner's own selection or answer: drawn dashed, in ink. */
  readonly own: Hue
}

export interface Theme {
  readonly name: "light" | "dark"
  readonly neutral: Neutrals
  readonly signal: Signals
}

export const light: Theme = {
  name: "light",
  neutral: {
    ground: "#F4F5F7",
    surface: "#FBFBFC",
    sunken: "#ECEEF1",
    line: "#DCE0E5",
    lineStrong: "#808994",
    text: "#161B22",
    textQuiet: "#3F4955",
    textMuted: "#5E6875",
    textWaiting: "#B3BAC3",
    action: "#161B22",
    onAction: "#FBFBFC",
    danger: "#993F00",
    onDanger: "#FBFBFC",
    inverse: "#161B22",
    onInverse: "#F4F5F7",
    focus: "#0072B2",
    scrim: "#161B2266"
  },
  signal: {
    link1: { fill: "#D5E5F3", line: "#0072B2", text: "#005A8C" },
    link2: { fill: "#FBE6C2", line: "#A87200", text: "#7F5500" },
    link3: { fill: "#F3DEEA", line: "#B0588A", text: "#8A3D69" },
    agree: { fill: "#CFEDE3", line: "#00875F", text: "#00664A" },
    conflict: { fill: "#F9DCCB", line: "#C85700", text: "#993F00" },
    attention: { fill: "#F6EFA6", line: "#928500", text: "#6B6200" },
    own: { fill: "#E4E7EB", line: "#161B22", text: "#161B22" }
  }
}

export const dark: Theme = {
  name: "dark",
  neutral: {
    ground: "#15181D",
    surface: "#1C2026",
    sunken: "#111418",
    line: "#2E343D",
    lineStrong: "#68727F",
    text: "#E6E9ED",
    textQuiet: "#B4BCC6",
    textMuted: "#8F99A5",
    textWaiting: "#4A525E",
    action: "#E6E9ED",
    onAction: "#15181D",
    danger: "#F5A577",
    onDanger: "#15181D",
    inverse: "#E6E9ED",
    onInverse: "#15181D",
    focus: "#56B4E9",
    scrim: "#080A0DA6"
  },
  signal: {
    link1: { fill: "#17324A", line: "#56B4E9", text: "#8CCBF0" },
    link2: { fill: "#3D2E10", line: "#E6A532", text: "#F0C46E" },
    link3: { fill: "#3A2132", line: "#D88AB6", text: "#E8B2D1" },
    agree: { fill: "#123A2F", line: "#3CC79A", text: "#7FDCBB" },
    conflict: { fill: "#3E2213", line: "#F07A3A", text: "#F5A577" },
    attention: { fill: "#3D3A12", line: "#E0D35A", text: "#EDE38C" },
    own: { fill: "#2A3038", line: "#E6E9ED", text: "#E6E9ED" }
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

/** 4 px steps. `space[3]` is 12 px. Primitives take these keys for gap and padding. */
export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const
export type Space = keyof typeof space

/** Small radii: things look cut, not pillowy. */
export const radius = { 0: 0, 1: 3, 2: 6, 3: 10 } as const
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
