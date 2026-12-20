import { Option } from "effect"

/**
 * What a stage is for, by its name:
 *
 * - `prod`: the live site, `tutor.<domain>`. Deployed by hand from main, behind the production environment's review.
 * - `dev`: the shared development site, `tutor-dev.<domain>`, deployed on every push to main. Its data is kept.
 * - `preview`: `pr-<n>`, one per pull request, deployed on every push to it and destroyed when it closes.
 * - `local`: a developer's own (`dev_<name>` from `alchemy dev`, or `local`), theirs to throw away.
 */
export type StageKind = "prod" | "dev" | "preview" | "local"

const PREVIEW = /^pr-[1-9][0-9]{0,6}$/
const LOCAL = /^(local|dev[_-][a-z0-9_-]+)$/i

/** The kind of a stage this stack deploys, or none for a name it refuses. */
export const stageKind = (stage: string): Option.Option<StageKind> => {
  if (stage === "prod" || stage === "dev") return Option.some(stage)
  if (PREVIEW.test(stage)) return Option.some("preview")
  return LOCAL.test(stage) ? Option.some("local") : Option.none()
}

/** A pull request's stage. */
export const previewStage = (pullRequest: number): string => `pr-${pullRequest}`

/** Why a stage name is refused, as the deploy says it. */
export const unknownStage = (stage: string): string =>
  `Unknown stage "${stage}". Deploy to prod, dev, pr-<n> (a pull request's) or your own dev_<name>.`
