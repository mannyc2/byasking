/** Which things two sequences have in common, in order. Both give the same answer for the same input every time. */

/**
 * The places of a longest rising run, by patience sorting: each value goes on the first pile whose top isn't smaller,
 * and a value's run goes through the top of the pile to its left.
 */
export const longestRise = (values: ReadonlyArray<number>): ReadonlySet<number> => {
  const tops: Array<number> = []
  const before: Array<number> = []
  values.forEach((value, i) => {
    let low = 0
    let high = tops.length
    while (low < high) {
      const middle = (low + high) >> 1
      if ((values[tops[middle] ?? 0] ?? 0) < value) low = middle + 1
      else high = middle
    }
    before[i] = low === 0 ? -1 : (tops[low - 1] ?? -1)
    tops[low] = i
  })
  const run = new Set<number>()
  for (let i = tops.at(-1) ?? -1; i >= 0; i = before[i] ?? -1) run.add(i)
  return run
}

export interface Aligned {
  readonly same: (from: number, to: number) => boolean
  /** How much it matters that two alike are matched. A long name should win over the space beside it. */
  readonly weight: (to: number) => number
}

/**
 * For each place in the second sequence, the place in the first it came from: the heaviest subsequence they share. What
 * they begin and end with is matched first, so an edit in a long line costs only as much as the part it touched.
 */
export const alignSequences = (from: number, to: number, { same, weight }: Aligned): ReadonlyMap<number, number> => {
  const pairs = new Map<number, number>()
  const shorter = Math.min(from, to)
  let head = 0
  while (head < shorter && same(head, head)) pairs.set(head, head++)
  let tail = 0
  while (tail < shorter - head && same(from - 1 - tail, to - 1 - tail)) {
    pairs.set(to - 1 - tail, from - 1 - tail)
    tail++
  }
  const rows = from - head - tail
  const columns = to - head - tail
  if (rows === 0 || columns === 0) return pairs

  const width = columns + 1
  const best = new Float64Array((rows + 1) * width)
  const at = (row: number, column: number) => best[row * width + column] ?? 0
  for (let row = rows - 1; row >= 0; row--) {
    for (let column = columns - 1; column >= 0; column--) {
      const skipped = Math.max(at(row + 1, column), at(row, column + 1))
      best[row * width + column] = same(head + row, head + column)
        ? Math.max(skipped, at(row + 1, column + 1) + weight(head + column))
        : skipped
    }
  }
  let row = 0
  let column = 0
  while (row < rows && column < columns) {
    const matched = same(head + row, head + column)
    if (matched && at(row, column) === at(row + 1, column + 1) + weight(head + column)) {
      pairs.set(head + column++, head + row++)
    } else if (at(row + 1, column) >= at(row, column + 1)) row++
    else column++
  }
  return pairs
}
