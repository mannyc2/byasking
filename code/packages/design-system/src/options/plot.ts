/** Small charts: one line, or one set of bars. The sentence above a chart says what it shows; these show its shape. */

/** Where a value sits between two others, from 0 to 1. */
export const fractionOf = (value: number, from: number, to: number): number =>
  to === from ? 0 : (value - from) / (to - from)

export interface PlotPoint {
  readonly x: number
  readonly y: number
}

export interface PlotRange {
  readonly from: number
  readonly to: number
}

/** A value with its name beside it. */
export interface PlotLabel {
  readonly at: number
  readonly label: string
}

export interface PlotMark extends PlotPoint {
  /** `dot` is where something is. `ring` is where something will happen. */
  readonly form: "dot" | "ring"
  /** Fills it with the tutor's highlighter, for what needs a look. */
  readonly attention?: boolean
}

/** One line over time, such as how likely a skill is to be recalled. */
export interface LinePlotOptions {
  /** What it shows, in a sentence. Screen readers hear this in place of the drawing. */
  readonly label: string
  readonly x: PlotRange
  readonly y: PlotRange
  /** In order. A curve needs enough of them to look smooth: about 40 across a phone. */
  readonly points: ReadonlyArray<PlotPoint>
  /** A level to compare with: a rule across, named at its end. Keep the name short; it takes width from the line. */
  readonly target?: PlotLabel
  /** Where we are: a rule down, named above. */
  readonly now?: PlotLabel
  readonly marks?: ReadonlyArray<PlotMark>
  /** Words along the foot. */
  readonly ticks?: ReadonlyArray<PlotLabel>
  readonly height?: number
}

export interface Bar {
  readonly key: string
  readonly value: number
  /** Under the bar: "Fri". Leave some out when there are many. */
  readonly tick?: string
  /** The bar in words: "Friday, 6 reviews". */
  readonly words: string
  /** The one we're in, in full ink. */
  readonly current?: boolean
}

/** An amount for each of a few days, such as the reviews coming up. */
export interface BarPlotOptions<M> {
  readonly label: string
  readonly bars: ReadonlyArray<Bar>
  readonly height?: number
  /** Which bar the page is saying more about. */
  readonly picked?: string | null
  readonly onPick?: (key: string) => M
}

export const PLOT_HEIGHT = 160

/** The tallest bar fills the chart. A chart of nothing but zeros stays flat. */
export const barHeights = (bars: ReadonlyArray<Pick<Bar, "value">>): ReadonlyArray<number> => {
  const most = Math.max(0, ...bars.map(({ value }) => value))
  return bars.map(({ value }) => fractionOf(value, 0, most))
}

/** Which side of its value a label hangs, so one near an edge stays inside the chart. */
export const labelSide = (at: number): "start" | "center" | "end" =>
  at < 0.12 ? "start" : at > 0.88 ? "end" : "center"
