import { contrastPairs, contrastRatio } from "@tutor/design-system/contrast"
import { type Theme, themes } from "@tutor/design-system/tokens"

export const contrast = (a: string, b: string): number | undefined =>
  /^#[0-9a-f]{6}$/i.test(a) && /^#[0-9a-f]{6}$/i.test(b) ? contrastRatio(a, b) : undefined

export interface ContrastCheck {
  readonly theme: Theme["name"]
  readonly label: string
  readonly fg: string
  readonly bg: string
  readonly minimum: number
  readonly ratio: number
  readonly pass: boolean
}

export const allContrastChecks = (): ReadonlyArray<ContrastCheck> =>
  Object.values(themes).flatMap((theme) =>
    contrastPairs(theme).map(({ back, fore, minimum, name }) => {
      const ratio = contrastRatio(fore, back)
      return { theme: theme.name, label: name, fg: fore, bg: back, minimum, ratio, pass: ratio >= minimum }
    })
  )
