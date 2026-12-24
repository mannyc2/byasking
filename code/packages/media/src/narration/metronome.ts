/** A recording with a tick where each word starts. It lets anyone hear that a clock keeps time, with no voice to pay for. */
import { Base64 } from "effect/encoding"
import type { StageTimeline } from "../clock/schema.ts"
import type { NarrationTrack } from "./track.ts"

const RATE = 8000
const HEADER = 44
const SILENCE = 128
/** 20 ms. */
const TICK = 160

/** Sound as a WAV file: one channel of eight bits a sample. */
const wav = (samples: Uint8Array): Uint8Array => {
  const file = new Uint8Array(HEADER + samples.length)
  const view = new DataView(file.buffer)
  const write = (at: number, text: string) => file.set(new TextEncoder().encode(text), at)
  write(0, "RIFF")
  view.setUint32(4, HEADER - 8 + samples.length, true)
  write(8, "WAVEfmt ")
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, RATE, true)
  view.setUint32(28, RATE, true)
  view.setUint16(32, 1, true)
  view.setUint16(34, 8, true)
  write(36, "data")
  view.setUint32(40, samples.length, true)
  file.set(samples, HEADER)
  return file
}

export const metronomeTrack = ({ durationMs, words }: StageTimeline, cacheKey: string): NarrationTrack => {
  const samples = new Uint8Array(Math.ceil((durationMs / 1000) * RATE)).fill(SILENCE)
  for (const { startMs } of words) {
    const from = Math.round((startMs / 1000) * RATE)
    for (let i = 0; i < TICK && from + i < samples.length; i++) {
      samples[from + i] = SILENCE + Math.round(40 * Math.sin(i * 0.7) * (1 - i / TICK))
    }
  }
  return { audioBase64: Base64.encode(wav(samples)), mimeType: "audio/wav", durationMs, wordTimings: words, cacheKey }
}
