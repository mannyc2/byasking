import type { CodeMorphSpec } from "../schema.ts"

/** One question asked better each time: every row, the rows that matter, then what they add up to. */
export const hardestSkills: CodeMorphSpec = {
  label: "Which skills are hardest?",
  language: "sql",
  steps: [
    {
      id: "scan",
      title: "Every row",
      caption: "This reads every review there is, with every column, to answer a question about one month.",
      focusLineIds: ["select", "from"],
      lines: [
        { id: "select", code: "SELECT *" },
        { id: "from", code: "FROM reviews" },
        { id: "order", code: "ORDER BY reviewed_at;" }
      ]
    },
    {
      id: "filter",
      title: "Only December",
      caption: "WHERE keeps the rows we asked about, and an index on the date lets the database go straight to them.",
      focusLineIds: ["index", "where"],
      lines: [
        { id: "index", code: "CREATE INDEX reviews_by_day ON reviews (reviewed_at);", signal: { link: "link1" } },
        { id: "gap", code: "" },
        { id: "select", code: "SELECT skill, grade" },
        { id: "from", code: "FROM reviews" },
        { id: "where", code: "WHERE reviewed_at >= '2026-12-01'", signal: { link: "link1" } },
        { id: "order", code: "ORDER BY reviewed_at;" }
      ]
    },
    {
      id: "group",
      title: "One row for each skill",
      caption:
        "GROUP BY turns the rows into one for each skill. WHERE ran before that. HAVING runs after, on the groups.",
      focusLineIds: ["group", "having"],
      lines: [
        { id: "select", code: "SELECT skill" },
        { id: "count", code: "  , count(*) AS reviews" },
        { id: "mean", code: "  , avg(grade) AS mean" },
        { id: "from", code: "FROM reviews" },
        { id: "where", code: "WHERE reviewed_at >= '2026-12-01'", annotation: "Rows, before they're grouped" },
        { id: "group", code: "GROUP BY skill", signal: { link: "link1" } },
        {
          id: "having",
          code: "{{filter}} count(*) >= 10",
          slots: [
            {
              id: "filter",
              label: "the word that filters groups",
              answer: "HAVING",
              hint: "It's WHERE for groups, and it comes after GROUP BY."
            }
          ],
          signal: { link: "link2" },
          annotation: "Groups, once they're counted"
        },
        { id: "order", code: "ORDER BY mean;" }
      ]
    },
    {
      id: "window",
      title: "With a rank",
      caption:
        "A window function looks across the groups without folding them up, so each skill keeps its row and gets its place.",
      focusLineIds: ["mean", "rank"],
      lines: [
        { id: "select", code: "SELECT skill" },
        { id: "mean", code: "  , avg(grade) AS mean" },
        { id: "rank", code: "  , rank() OVER (ORDER BY avg(grade)) AS hardest", signal: { link: "link1" } },
        { id: "count", code: "  , count(*) AS reviews" },
        { id: "from", code: "FROM reviews" },
        { id: "where", code: "WHERE reviewed_at >= '2026-12-01'" },
        { id: "group", code: "GROUP BY skill" },
        { id: "having", code: "HAVING count(*) >= 10" },
        { id: "order", code: "ORDER BY hardest;" }
      ]
    }
  ]
}
