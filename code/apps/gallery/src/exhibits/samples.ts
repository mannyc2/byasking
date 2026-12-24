import { Level } from "@tutor/domain"
import { DateTime } from "effect"

/** A fixed moment, so a URL always shows the same thing. */
export const now = DateTime.makeZonedUnsafe("2026-12-19T10:20:00Z", { timeZone: "Europe/Athens" })

/** The learner's address, wherever an exhibit shows one. */
export const EMAIL = "ada@example.com"

/** The skills the exhibits talk about, as a learner a few weeks in has them. */
export const skills = [
  { key: "paradox", title: "Meno's paradox", detail: "Plato's Meno", level: Level.make(3), due: { days: -2 } },
  { key: "recollection", title: "Recollection", detail: "Plato's Meno", level: Level.make(1), due: { hours: 3 } },
  { key: "layers", title: "Layers and services", detail: "Effect 4", level: Level.make(4), due: { days: 4 } }
] as const

export const inTime = (parts: Partial<DateTime.DateTime.PartsForMath>) => DateTime.add(now, parts)
