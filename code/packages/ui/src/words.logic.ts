/** Words from the middle of a sentence, as a button or a label says them. */
export const asLabel = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1)

/** Names joined as a sentence says them: "A", "A and B", "A, B and C". */
export const listed = (names: ReadonlyArray<string>): string =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`

/** "1 review", "3 reviews". For things whose plural only takes an "s". */
export const counted = (count: number, thing: string): string => `${count} ${thing}${count === 1 ? "" : "s"}`

/** "1 review is due", "3 reviews are due, 1 of them overdue", "2 reviews are overdue". */
export const reviewsDue = ({ due, overdue }: { readonly due: number; readonly overdue: number }): string => {
  const all = `${counted(due, "review")} ${due === 1 ? "is" : "are"}`
  if (overdue >= due) return `${all} overdue`
  return overdue > 0 ? `${all} due, ${overdue} of them overdue` : `${all} due`
}
