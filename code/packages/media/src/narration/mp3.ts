/** How long an MP3 plays, from its frame headers. A provider that sends sound and nothing else leaves us to count. */

const bitrates = {
  full: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  low: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
} as const
/** By the header's version bits: MPEG 2.5, then one nobody uses, MPEG 2 and MPEG 1. */
const rates = [[11_025, 12_000, 8000], [], [22_050, 24_000, 16_000], [44_100, 48_000, 32_000]] as const
const MPEG1 = 3
const LAYER3 = 1

interface Frame {
  readonly bytes: number
  readonly seconds: number
}

const frameAt = (sound: Uint8Array, at: number): Frame | undefined => {
  const [sync = 0, kind = 0, speed = 0] = sound.subarray(at, at + 3)
  if (sync !== 0xff || (kind & 0xe0) !== 0xe0 || ((kind >> 1) & 3) !== LAYER3) return undefined
  const version = (kind >> 3) & 3
  const kilobits = bitrates[version === MPEG1 ? "full" : "low"][speed >> 4] ?? 0
  const rate = rates[version]?.[(speed >> 2) & 3] ?? 0
  if (kilobits === 0 || rate === 0) return undefined
  const samples = version === MPEG1 ? 1152 : 576
  return {
    bytes: Math.floor((samples * kilobits * 125) / rate) + ((speed >> 1) & 1),
    seconds: samples / rate
  }
}

/** Past the tag that can come first, whose length is four bytes of seven bits. */
const firstFrame = (sound: Uint8Array): number => {
  const [i, d, three] = sound
  if (i !== 0x49 || d !== 0x44 || three !== 0x33) return 0
  return 10 + sound.subarray(6, 10).reduce((size, byte) => size * 128 + (byte & 0x7f), 0)
}

/** In milliseconds, or 0 for bytes that hold no MP3. */
export const mp3DurationMs = (sound: Uint8Array): number => {
  let seconds = 0
  let at = firstFrame(sound)
  while (at < sound.length) {
    const frame = frameAt(sound, at)
    if (frame !== undefined) seconds += frame.seconds
    at += frame?.bytes ?? 1
  }
  return Math.round(seconds * 1000)
}
