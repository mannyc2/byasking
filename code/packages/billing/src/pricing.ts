/**
 * What a call to an Anthropic model costs, from its token counts. Prices are Anthropic's list prices as of 2026-12-20
 * (https://platform.claude.com/docs/en/about-claude/pricing), in micro-cents for each thousand tokens: one dollar for a
 * million tokens is 100,000 of them. Whole numbers all the way, rounded up once at the end.
 */
import { MicroCents } from "./schema.ts"

/** A call's tokens, as the provider counts them. `input` is all of the prompt; the cached parts are within it. */
export interface TokenCounts {
  readonly input: number
  readonly output: number
  readonly cacheRead?: number | undefined
  readonly cacheWrite?: number | undefined
}

interface Rates {
  readonly input: number
  readonly cacheRead: number
  /** The five-minute cache, the only one the hosted tutor can write. */
  readonly cacheWrite: number
  readonly output: number
}

/** Rates from dollars for a million tokens. A five-minute cache write is always a quarter over the input price. */
const perMillion = (input: number, cacheRead: number, output: number): Rates => ({
  input: Math.round(input * 100_000),
  cacheRead: Math.round(cacheRead * 100_000),
  cacheWrite: Math.round(input * 125_000),
  output: Math.round(output * 100_000)
})

interface ModelPrice {
  readonly rates: Rates
  /** Some models charge the whole request more once its prompt passes a length. */
  readonly long?: { readonly over: number; readonly rates: Rates } | undefined
}

const opus4 = { rates: perMillion(5, 0.5, 25) }
const MODEL_PRICES: Readonly<Record<string, ModelPrice>> = {
  "claude-fable-5-2": { rates: perMillion(8, 0.2, 40) },
  "claude-fable-5-1": { rates: perMillion(10, 0.25, 50) },
  "claude-fable-5": { rates: perMillion(10, 1, 50) },
  "claude-opus-5-5": { rates: perMillion(4, 0.2, 20) },
  "claude-opus-5": opus4,
  "claude-opus-4-8": opus4,
  "claude-opus-4-7": opus4,
  "claude-opus-4-6": opus4,
  "claude-opus-4-5": opus4,
  "claude-sonnet-5-5": { rates: perMillion(2, 0.1, 10) },
  "claude-sonnet-5": { rates: perMillion(2, 0.2, 10) },
  "claude-sonnet-4-6": { rates: perMillion(3, 0.3, 15) },
  "claude-haiku-5-5": {
    rates: perMillion(0.1, 0.01, 0.5),
    long: { over: 100_000, rates: perMillion(0.5, 0.05, 2.5) }
  },
  "claude-haiku-4-5": { rates: perMillion(1, 0.1, 5) }
}

/** What a model with no price here is charged at: the dearest current one, so a new model can't spend unseen. */
const DEAREST: ModelPrice = { rates: perMillion(10, 1, 50) }

/** A model's id without the release date some ids end in. */
const undated = (model: string): string => model.replace(/-\d{8}$/u, "")

export const isPriced = (model: string): boolean => Object.hasOwn(MODEL_PRICES, undated(model))

/** What one call costs. Each call is priced on its own, since a long prompt changes its price. */
export const costOf = (model: string, tokens: TokenCounts): MicroCents => {
  const { long, rates } = (isPriced(model) ? MODEL_PRICES[undated(model)] : undefined) ?? DEAREST
  const { input, output, cacheRead = 0, cacheWrite = 0 } = tokens
  const rate = long !== undefined && input > long.over ? long.rates : rates
  const uncached = Math.max(0, input - cacheRead - cacheWrite)
  const thousandths =
    uncached * rate.input + cacheRead * rate.cacheRead + cacheWrite * rate.cacheWrite + output * rate.output
  return MicroCents.make(Math.ceil(thousandths / 1000))
}
