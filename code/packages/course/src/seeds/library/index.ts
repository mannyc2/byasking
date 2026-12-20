import { ethics } from "./ethics.ts"
import { euclid } from "./euclid.ts"
import { federalist } from "./federalist.ts"
import { meno } from "./meno.ts"
import { programs } from "./programs.ts"
import { republic } from "./republic.ts"
import type { StarterCourse } from "./types.ts"

export type { StarterCourse, StarterDiagram, StarterSource } from "./types.ts"

/** The starter catalogue: public-domain and original texts, each with a skill map, checked beats and drawings. */
export const STARTER_LIBRARY: ReadonlyArray<StarterCourse> = [meno, republic, euclid, ethics, programs, federalist]
