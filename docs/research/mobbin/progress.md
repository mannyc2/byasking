# Progress, Skill and Today components: Mobbin research

22 searches across iOS and web. Each finding comes from looking at the screen images.

---

## 1. Today screen: DueReviews, CourseProgress, Due, AgentActivity

**Pattern**
- **Brilliant (iOS and web)** keeps one action per screen. The course path scrolls behind a white bottom sheet (radius about 24) that holds the lesson name in bold sans and one full-width 52 pt primary ("Start", "Practice"). A 44 pt circular secondary (restart icon) can sit beside it. On web, the course card sits on the left and the path with the same sheet on the right. There is no other button.
- **Duolingo home** has a sticky coloured unit banner and a zig-zag of 3D coins. Pressing a coin opens a popover with the title and one button ("START +40 XP"). Locked content is grey, and the next locked section shows "Up next / Section 3 / Jump here?".
- **Hims/Hers home** is the best model for AgentActivity. A white tile holds one serif-weight sentence, "A provider is reviewing your treatment request". Under it sits a 4-step stepper with a coloured bar and a step label under each stop (Requested, Reviewed, Shipped, Delivered). It is placed above everything else and has no button; the whole tile opens it.
- **Agent run surfaces on web** (Rox, Copilot, Browserbase) show "Step 1 of 7", time left, and a thin progress bar with the current sub-step as a quiet line ("Reading magazinebbm.com"). Copilot puts Cancel bottom right as a secondary. Browserbase shows a "Running" chip with a spinner.
- **Todoist Upcoming** has a week strip at the top. The Overdue group comes first with a red "Reschedule" text action, then day groups ("Feb 4 · Today · Wednesday"). **Craft** has collapsible "This Week" and "This Month" groups.
- **Asana iOS home** has a dismissable "A task is due in 3 days" tile with one row and a full-width "View task" button.

**Direction for us**
- `Today` layout: **AgentActivity** (only when live), then **DueReviews**, then **CourseProgress** rows, then a SessionSummary short form. Exactly one ink primary on the view: DueReviews "Start" when reviews are due, otherwise CourseProgress "Resume".
- **DueReviews**: the serif subheading 20 says it in words ("6 reviews are due, 2 of them overdue"). Below it are up to 3 skill rows (skill name, then the Due chip on the right), a "Show all" text link, then the full-width ink "Start" (48 pt web, 52 pt iOS, pinned above the home indicator on phone). The compact variant (Today on phone, widget) shows the sentence and the button only. Empty state: "Nothing is due. Next review is Thursday." with no button, which gives the primary to Resume. Loading: skeleton lines, not spinners. Pressing Start opens the review session. On return, the count animates down (200 ms).
- **Due** (a chip/text primitive, not a coloured pill): `overdue` is attention (highlighter yellow fill behind the word "Overdue"), `now` is ink text "Due now", `today` is "Due today" in secondary text, and `later` is the day word ("Thursday") in small text. Only overdue gets a signal. The rest is type weight.
- **CourseProgress**: a row (phone, TUI) or tile (web grid of at most 3, not identical cards; use a list with dividers when there are more than 3). It shows the course title (serif 20), the next skill as a sentence ("Next: Meno's paradox"), and a thin 4 px progress bar in ink on a grey track. The percent is not glued to the bar; put "12 of 31 skills at target" as a separate small line. The secondary button is "Resume" unless this row holds the view's primary.
- **AgentActivity**: one line, "Claude Code is tutoring Meno's paradox now", with a 6 px live dot (agree green, pulsing at 1.2 s, static under reduced motion). "Watch" is a secondary button that opens the live stage read-only. Optionally add the Hims-style stepper when the agent is in a diagnostic (Placing, Teaching, Checking). When it finishes, the row turns into "Claude Code finished: 2 levels changed", with "See summary", and stays until it is seen.

**Examples**
- [Brilliant: path with bottom sheet and one primary](https://mobbin.com/screens/6944afbd-b79f-4247-ad71-6972823ec2fa) `id: 6944afbd-b79f-4247-ad71-6972823ec2fa screens`
- [Brilliant web: course card and path with Start](https://mobbin.com/screens/45ede6ec-1ebd-498f-9a48-2636087f1be4) `id: 45ede6ec-1ebd-498f-9a48-2636087f1be4 screens`
- [Hims: "A provider is reviewing" status tile with stepper](https://mobbin.com/screens/338ce5a5-d309-4aca-bc4b-b1c12131a7d0) `id: 338ce5a5-d309-4aca-bc4b-b1c12131a7d0 screens`
- [Todoist: Upcoming with Overdue group and day groups](https://mobbin.com/screens/4159b14b-0ff2-4130-8844-616b858a7e78) `id: 4159b14b-0ff2-4130-8844-616b858a7e78 screens`

**Tension**: Duolingo and Brilliant colour every node with the course hue. We keep the ground grey and the nodes ink. Todoist joins "Feb 4 · Today · Wednesday" with separators, which breaks Decision 14. Our pick: put the day word in the heading ("Today") and the date as a separate small line or a right-aligned secondary.

---

## 2. ReviewForecast

**Pattern**
- **Apple Health Steps** has a D/W/M/6M/Y segmented control. Above the chart sit a small label ("AVERAGE"), a large number with its unit in smaller grey, and the date range. Bars are a single hue on a faint grid with right-side axis numbers. Pressing a bar swaps the header for that bar's total and draws a thin vertical rule from the bar to the header.
- **Strava Progress** shows 12 weeks as dots on a line. The last point is highlighted with a halo, and its value ("18 km") sits at the top right of the plot.
- **Oura trends** use 7d/30d pill toggles and dashed segments where data is missing.

**Direction for us**
- `ReviewForecast` parts: `Header` (Facts: "Busiest day" Thursday, "Total" 41 reviews), `Range` (segmented "2 weeks" and "Month"), `Plot`, `Selection`.
- Bars are neutral grey (ink at 25%). Today's bar is ink. Days with overdue carry-over get a hatched top section, not a colour. Radius 3 on top corners only, with a 4 px gap.
- Pressing or hovering a bar shows a Facts callout (weekday as a heading, then "Reviews 9" and "Skills 4"), joined by a 1 px ink rule, like Apple Health. There is no tooltip with separators.
- Empty state: a flat baseline and "No reviews scheduled in the next two weeks".
- TUI: one line of block characters `▁▂▅▇▃` with today's day underlined. The phone compact form is a 7-day sparkline under DueReviews.

**Examples**
- [Apple Health: weekly bars with average header](https://mobbin.com/screens/92cf868c-3d1c-434b-aba1-ea52a196e03a) `id: 92cf868c-3d1c-434b-aba1-ea52a196e03a screens`
- [Apple Health: selected bar with rule to header](https://mobbin.com/screens/51dd8941-0326-4b0d-8f48-b5fbbcdd3539) `id: 51dd8941-0326-4b0d-8f48-b5fbbcdd3539 screens`
- [Strava: 12-week trend with highlighted last point](https://mobbin.com/screens/5954f4ba-c9bb-4f3a-b2fb-ee51ccd561b0) `id: 5954f4ba-c9bb-4f3a-b2fb-ee51ccd561b0 screens`

**Tension**: all of these colour the bars with the brand hue (orange). Our pick is grey bars with an ink "today", since no bar is something the tutor points at.

---

## 3. LevelMeter, LevelLadder, RaiseLevel, MissingEvidence

**Pattern**
- **Khan Academy** has a 4-segment "castle" glyph next to every skill row (purple fill per level, grey empty), with "80/100 points" under the name. The unit header shows "500/1,300 (38%) Mastery Points". After a quiz, an ink-navy top block lists "Leveled up 4 skills, Leveled down 2 skills, No change 0" as label-over-value pairs. Below it, a "Skill level changes" list shows each skill with *before glyph → arrow → after glyph* (green up, red down). A full-width Done is pinned at the bottom.
- **Oura "Key metric"** is a segmented meter of 4 rounded segments with a dot marker on the current one, end labels ("Pay attention" and "Optimal"), and the value with a word ("79 GOOD").
- **Base44 Levels (web)** is the best LevelLadder and MissingEvidence model. Five stacked rows: a reached level shows "Explorer reached" and a full grey bar. The current level is expanded with a green bar, "3 more milestones to reach Maker", and a 3-column checklist (check-circle for met, empty circle for unmet). Later levels show a padlock with greyed text and "Complete the previous level first".
- **WHOOP Levels** shows a large current badge, a bar with "13 more Recoveries to Level 9", and a grid of rungs, each with its requirement ("Level 4, 14 Recoveries"). Future rungs show a padlock.
- **Tripadvisor milestone** uses a ticked scale (1, 2, 3, 5, 10, 20, 50, 100+) with "1 more review to reach Newbie".

**Direction for us**
- **LevelMeter** (primitive, used everywhere): 5 segments for levels 1 to 5, so level 0 has none filled. Each segment is 6 px tall and radius 3 in the full variant, or 4 px in the inline variant. Filled is ink, empty is ink at 12%. The level word sits beside it, not joined by a separator: "Can do with help" in label 15/500, with "Level 3" as small secondary text on its own line, or only in the accessible name. Variants: `inline` (row trailing), `full` (with words under each segment, for detail pages), `glyph` (16 px, for map nodes and the widget), and `tui` (`▰▰▰▱▱`). A target level shows as a dashed outline on that segment (the "own" form reused as "goal").
- **LevelLadder**: a vertical list of 6 rungs, top level last (reading order 0 to 5), modelled on Base44 but rows with dividers, not cards. Reached rungs show their word plus "Reached 3 Dec" small. The current-to-next rung is expanded and shows MissingEvidence. Later rungs use muted text and no padlock (levels are not "locked", just not reached). In the target rung, the segment carries the dashed goal form.
- **MissingEvidence**: a checklist. A met row has a solid ring (agree, bluish green) with a check and the evidence link ("Explained recollection in your own words, 12 Dec"). An unmet row is an empty 1.5 px ink circle with the requirement in words ("Apply it to a new case without hints"). One line above says the gap in words: "2 more checks to reach Independent". Pressing an unmet row offers "Practise this", which starts a session aimed at that requirement.
- **RaiseLevel**: a secondary button "Ask to raise my level" on the skill page. Press it to open a sheet (iOS) or popover (web) with the tutor's serif reply. If granted, the LevelMeter fills one segment (480 ms, one ease) and a quiet agree ring pulses once, with no confetti. If refused, the sheet shows a sentence ("Not yet. Two things are missing.") and the MissingEvidence list, with "Practise the first one" as the primary and "Close" as a secondary. Loading shows "Claude is checking your evidence…" with skeleton rows.

**Examples**
- [Base44: levels with current checklist and locked levels](https://mobbin.com/screens/aa7aea9d-42a2-4900-91fd-9ba2e8e1be19) `id: aa7aea9d-42a2-4900-91fd-9ba2e8e1be19 screens`
- [Khan Academy: skill level changes before and after](https://mobbin.com/screens/27314584-b77a-4ad4-bda9-b6b6f6d149eb) `id: 27314584-b77a-4ad4-bda9-b6b6f6d149eb screens`
- [WHOOP: level ladder with requirement per rung](https://mobbin.com/screens/625b323d-2f06-4bc4-a916-2b74b112d241) `id: 625b323d-2f06-4bc4-a916-2b74b112d241 screens`
- [Oura: segmented key-metric meter with word](https://mobbin.com/screens/617fe7b4-c91a-427b-a0f2-184ee8deb1ed) `id: 617fe7b4-c91a-427b-a0f2-184ee8deb1ed screens`

**Tension**: Khan's "13/13 correct · 415 energy pts" and Oura's "79 GOOD" are exactly the joined values Decision 14 bans. We split them into Facts. Oura and Khan both use tracked uppercase labels ("LEVELED UP", "KEY METRIC"), which are banned eyebrows; we use sentence-case label 15/500. WHOOP and celebration screens (Numo, Liven, Any Distance) use badges, confetti and glows, which we reject: a level change is information, not a reward.

---

## 4. SkillMap

**Pattern**
- **Cofounder (web)** is very close to what we need. Stage columns are headed by small labels. Each node is a compact row: icon, name, and a status line ("Needs your input", "Agent can do this"). Done nodes get a green check, not-yet nodes are greyed, and dotted connectors run between columns. Selecting a node opens a right panel with "What becomes true", "How to move this forward", "To complete" (a requirement checkbox), a "Mark complete" ink button and "Ask Cofounder" as a secondary.
- **Jira dependencies** use small cards with labelled edges ("blocks"), a zoom bar (63%, Fit, Reset), and a context menu ("Highlight related work item").
- **Unity Pathways** uses dashed connectors from parent to children clusters.
- **Khan unit list** is the outline layout for phones: section headers, rows with a level glyph, and an "Up next for you" label with a left marker on the next row.
- **Brilliant path** shows nodes with the label beside them. The current node has a ring, done nodes a check, and future nodes are grey.

**Direction for us**
- Two layouts from one data model: `graph` (web, iPad) and `outline` (phone, TUI). Outline is indented rows ordered by prerequisites, with a prerequisite count shown as "Needs: Recollection, Elenchus" on a second small line, not as arrows.
- **Node** has a name (UI label 15/500), a LevelMeter glyph, and a state form. The states reuse the four existing forms plus muted text:
  - `locked`: prerequisites not met. Muted text, dotted grey outline, no glyph.
  - `in progress`: ink outline with the partial LevelMeter.
  - `due`: attention highlighter behind the name.
  - `at target`: solid ring (agree).
  - `mastered` (level 5): filled ink node with ground-coloured text.
- Edges are 1 px ink at 30%. Hovering or selecting a node draws its prerequisite chain in ink and fades the rest (200 ms).
- **Modes**:
  - `view`: pressing a node opens a side panel on web or a sheet on phone, Cofounder-style. It holds Facts (Level, Target, Next review), MissingEvidence for the next level, and one primary ("Start", "Review now" or "Resume").
  - `placing` (during a diagnostic): nodes appear as the tutor places them. The node being tested carries a link hue matching the caption word. Placed nodes animate from muted to their level (320 ms). The learner cannot edit.
  - `editing`: drag a node to reorder, or drag from a node's edge handle to another node to add a prerequisite. Each change shows an undo snackbar. Cycles are refused with a conflict strike on the would-be edge and the sentence "That would make Recollection depend on itself."
- Controls for the graph: Fit, zoom, and a "Show: all / due / not at target" filter. On phone there are no zoom controls; the outline is the default and the graph opens full-screen on request.
- TUI: tree glyphs (`├─`), a `▰▰▱▱▱` meter, and state as a word in brackets.

**Examples**
- [Cofounder: stage map with node detail panel](https://mobbin.com/screens/79463fb7-052d-4a6f-ba53-d59ffe8a4851) `id: 79463fb7-052d-4a6f-ba53-d59ffe8a4851 screens`
- [Jira: dependency graph with labelled edges and zoom](https://mobbin.com/screens/a0c33552-efdb-4cc7-b228-0e86e0c33b7d) `id: a0c33552-efdb-4cc7-b228-0e86e0c33b7d screens`
- [Khan Academy: unit outline with level glyphs and up next](https://mobbin.com/screens/61b9f0d5-65d9-4e20-85c2-42be857005d8) `id: 61b9f0d5-65d9-4e20-85c2-42be857005d8 screens`
- [Unity: pathway tree with dashed connectors](https://mobbin.com/screens/d38cb5ea-aa49-49a6-b21d-27ab515bfe8a) `id: d38cb5ea-aa49-49a6-b21d-27ab515bfe8a screens`

**Tension**: Jira and Cofounder draw every node as a card, which looks fine there but is "cards everywhere" for us. Our pick: nodes are outlined labels (radius 6) with no shadow. Skill states also need five looks while we have four state forms. The mapping above reuses the forms and adds only "locked" (muted and dotted), so no new hue is needed.

---

## 5. RetentionCurve

**Pattern**
- **Oura Sleep Health and Stress** put a serif state sentence above the chart ("Sailing steady, with room to smooth the waters"). The smooth line has band labels on the right axis (Optimal, Good, Fair), a vertical "today" rule with a pill label ("Jul 9–22: 79"), and months along the bottom. A missing stretch is dashed.
- **Oura weekly trends** are a white line on dark with a dashed baseline at the average.
- The **Vocabulary** stats screen draws a bell curve with a "You" marker (ring) and an "Average" dashed line.

**Direction for us**
- `RetentionCurve` (full): the serif sentence comes first ("You'll likely recall this until Friday"). The plot shows recall probability decaying in a 2 px ink line. The target is a dashed horizontal line labelled at the right ("Target 90%" as small text). "Now" is a 1 px ink vertical rule with a pill label (radius 3, "Now"). The next review is a ring marker where the curve meets the target, labelled with its day. Past reviews appear as small dots where the curve resets upward, giving a sawtooth over time.
- Below the plot, Facts: Recall now 94%, Next review Friday, Reviews so far 5.
- Sparkline variant: 80 × 24, curve and target line only, with a dot for now. It sits in skill rows and the SkillMap panel.
- Use no colour except for one case: when recall is already below the target, the "now" dot gets the attention fill.

**Examples**
- [Oura: serif state sentence, banded axis, today rule](https://mobbin.com/screens/617fe7b4-c91a-427b-a0f2-184ee8deb1ed) `id: 617fe7b4-c91a-427b-a0f2-184ee8deb1ed screens`
- [Oura: two-tab trend with current-week pill](https://mobbin.com/screens/df2947ab-3f93-4f4b-98b2-47cc07cc28ab) `id: df2947ab-3f93-4f4b-98b2-47cc07cc28ab screens`
- [Vocabulary: curve with You marker and average line](https://mobbin.com/screens/ab8cfc23-fe79-4778-84ee-ddc2895aab55) `id: ab8cfc23-fe79-4778-84ee-ddc2895aab55 screens`

**Tension**: Oura is dark with a gradient-coloured line and a tracked uppercase eyebrow ("LOOKING GOOD"). We keep the light ground, use an ink line, and leave the state to the serif sentence. The serif-sentence-over-chart move itself is strongly on-brand for us.

---

## 6. EvidenceList, Misconceptions, CorrectGrade, HistoryList

**Pattern**
- **Duolingo answer reporting** puts a flag icon in the "Incorrect" banner. It opens an iOS action sheet ("My answer should have been accepted.", "There's an issue with the English word.", "Something else went wrong.") and then a dark toast, "Issue successfully reported!". **Uxcel** is the same, ending in a green top banner. **Mimo and Speak** open a full sheet with a free-text box and a disabled Report/Submit until text is typed.
- **Undo snackbars**:
  - Quo: a dark ink bar above the tab bar reading "Alert deleted", with "Undo" right-aligned.
  - Cal AI: a white bar with a check icon, "Ingredient removed" and an underlined "Undo".
  - Notion: a small centred pill, "Moved to … Undo".
- **Activity history**:
  - Basecamp: each day is an ink-filled header pill ("YESTERDAY, WEDNESDAY, JUNE 17"). Empty days show as outlined pills with "No activity". A vertical timeline rail runs on the left. The filters read as a sentence: "Showing All projects by Everyone".
  - Vercel: month headers, a filter row (projects, users, date range, "Filter by Event"), relative time right-aligned, and nested child rows indented under a parent.
  - ClickUp: collapses runs into "6 more updates".

**Direction for us**
- **EvidenceList**: rows grouped by session, newest first. Each row has the prompt excerpt (serif 16), the learner's answer, and a state form:
  - correct: solid ring (agree)
  - wrong: strike (conflict)
  - corrected by learner: dashed "own" ring with the small text "You changed this"
  - voided: muted text with a line-through and "Removed"
  A trailing "…" menu holds "Change grade" and "Remove". Each row links back to the stage moment.
- **Misconceptions**: a list with two groups, "Open" and "Resolved". An open row has the misconception stated in serif, the date seen, and "Work on this" as a secondary. A resolved row is muted and shows "Resolved 12 Dec" plus the check that resolved it.
- **CorrectGrade**: inline on web (the row expands into three radio choices, "It was right", "It was wrong" and "Remove this check", plus an optional "Why?" textarea). On iOS it is a sheet with the same choices, not an action sheet, because the learner may need to say why. There is no rating of recall; the choices are about the grade, never about "how well I knew it".
  - On save: the row changes form at once.
  - If a level depends on the check, a sentence appears: "This lowers Recollection to Can follow."
  - An ink snackbar appears for 6 s: "Grade changed" with "Undo". It sits above the home indicator or tab bar on iOS and bottom-left on web, at radius 6.
  - Error: the row reverts and the snackbar says "Couldn't save. Try again" with "Retry".
- **HistoryList**: day groups. The header is the day word in label 15/500 ("Yesterday"), with the date as separate small text right-aligned (no separator). Under each day are session rows (course, skill, length) with their checks nested and indented, Vercel-style. A run of more than 3 checks collapses into "4 more checks". Filters are chips: Course, Skill, Result (Correct, Wrong, Changed by you, Removed), and a date range. Empty days are omitted, not shown as "No activity". TUI: the same groups, with filters as flags.

**Examples**
- [Duolingo: reporting an answer flow](https://mobbin.com/flows/d895854a-58fd-4d16-9384-55c08b7373b2) `id: d895854a-58fd-4d16-9384-55c08b7373b2 flows`
- [Cal AI: removed with undo snackbar](https://mobbin.com/screens/40763f3a-12f4-44f1-8df0-91dfcdf718c5) `id: 40763f3a-12f4-44f1-8df0-91dfcdf718c5 screens`
- [Vercel: activity grouped by month with filters and nested rows](https://mobbin.com/screens/a111dca7-48a2-4456-bba7-acec68ff70f0) `id: a111dca7-48a2-4456-bba7-acec68ff70f0 screens`
- [Basecamp: day-grouped timeline with sentence filters](https://mobbin.com/screens/3119c9f0-832e-448d-b750-03e5a806e9f6) `id: 3119c9f0-832e-448d-b750-03e5a806e9f6 screens`

**Tension**: the strong apps treat a grade dispute as *reporting a bug*, sent off to a team with a "thanks for your feedback" toast. For us the learner's correction takes effect immediately and is reversible. So it gets an undo snackbar, not a thank-you. Basecamp's uppercase day pills are banned eyebrows; we keep the structure and use sentence case.

---

## 7. SessionSummary

**Pattern**
- **Uxcel** shows a check icon, "Lesson complete", and a subline. Under them are three bordered rows, each with a label on the left and a value on the right (Pixels 305, Accuracy 75%, Time 01:47). An ink-violet Continue is the primary and "Share lesson" a secondary.
- **Mimo** shows three stat columns and a daily-goal bar ("120/200 XP").
- **Brilliant and Imprint** show one big number and a dark pill Continue.
- **Khan quiz results** show leveled up/down counts, then the before→after skill list (see section 3).
- **Duolingo** shows mascot art and three coloured stat boxes.

**Direction for us**
- `SessionSummary` (full, shown when a session ends, phone full-screen or a web page section). Each part has a serif heading 26 and a short list:
  1. The headline sentence, in serif 26 ("You worked through Meno's paradox and the theory of recollection.").
  2. Covered: a list of skills.
  3. Struggled: misconceptions with "Work on this".
  4. Level changes: Khan-style rows with the before LevelMeter, an arrow, and the after LevelMeter. A rise gets an agree ring on the new segment; a drop gets the conflict strike on the lost segment.
  5. Next reviews: Facts (Thursday 3 skills, Saturday 1 skill).
  6. Next: one sentence plus the single ink primary, "Continue" or "Done".
- Facts take the Uxcel row form but without per-row borders: one list with dividers.
- Short form on Today: one sentence and a "See summary" link, plus level-change chips when there are any. It is dismissed once seen.
- With no level changes, the section is omitted rather than reading "No change 0".

**Examples**
- [Uxcel: lesson complete with label and value rows](https://mobbin.com/screens/b133afa4-f09c-4997-8dee-4cb2114f9b58) `id: b133afa4-f09c-4997-8dee-4cb2114f9b58 screens`
- [Khan Academy: course challenge results and level changes](https://mobbin.com/screens/bde4e7f8-4344-4aed-ba43-ece6aef67764) `id: bde4e7f8-4344-4aed-ba43-ece6aef67764 screens`
- [Mimo: lesson complete with stat columns and goal bar](https://mobbin.com/screens/b5772854-5c51-4fca-b828-0df669bfa4d4) `id: b5772854-5c51-4fca-b828-0df669bfa4d4 screens`

**Tension**: every completion screen here leads with an icon or illustration above the heading (banned) and celebrates XP. We lead with the serif sentence and put substance (what changed) where they put the trophy.

---

## 8. DueWidget (iOS)

**Pattern**
- **Duolingo**: medium and small widgets showing "847 days" with a week row of checks, plus mascot art and a red alarm tint when the streak is at risk.
- **Brilliant**: small squares, one with the course name and next lesson ("Thinking in Code / Warm Up"), one with the streak count.
- **Mimo and Liven**: week-dot rows.
- **Vocabulary**: a widget with a serif word, a definition and an example sentence on a neutral ground. It is the closest in tone to us.

**Direction for us**
- Small widget: the count in serif 34 ("6"), with "reviews due" under it in UI 15. When some are overdue, an attention highlighter sits behind "2 overdue" on a third line. The whole widget deep-links to Start reviews.
- Medium widget: the count block on the left. On the right, up to 3 skill names with LevelMeter glyphs and a Due word each.
- When nothing is due: "Next review Thursday" in secondary text.
- AgentActivity can also be a Live Activity on the Lock Screen: "Claude Code is tutoring Meno's paradox", with the live dot.
- Ground #F4F5F7 in light, following the system appearance in dark. No mascot, no streak guilt, no red alarm state.

**Examples**
- [Vocabulary: serif word widget on neutral ground](https://mobbin.com/screens/01b7b667-ea50-47ef-9e6f-e563030e0b36) `id: 01b7b667-ea50-47ef-9e6f-e563030e0b36 screens`
- [Brilliant: next-lesson and streak small widgets](https://mobbin.com/screens/a46d4ab2-a163-416b-8943-af2586fe49bd) `id: a46d4ab2-a163-416b-8943-af2586fe49bd screens`
- [Duolingo: streak-at-risk widgets](https://mobbin.com/screens/7d0f39fd-a349-4ef0-9a3b-d907200515fa) `id: 7d0f39fd-a349-4ef0-9a3b-d907200515fa screens`

**Tension**: the market's widgets sell the streak with loss-aversion art. We show what is due and nothing to feel bad about; the attention fill is the only signal.

---

## Design system changes suggested
1. **Add the LevelMeter as a core primitive**: 5 ink segments, level 0 empty, with `inline`, `full`, `glyph` and `tui` variants. It is reused by rows, the map, the ladder, the summary and the widget. The target level uses the dashed "own" form as "goal".
2. **Define skill state forms** from the existing four: locked = muted and dotted, due = attention, at target = agree ring, mastered = ink fill. No new hue.
3. **Chart tokens**: line 2 px ink; grid 1 px ink at 8%; target dashed 1 px; "now" rule 1 px ink with a radius-3 pill label; bars ink at 25% and today in ink; hatching for overdue.
4. **Serif state sentence** above every progress view (the Oura move without its eyebrow) as a named part: `Progress.Headline`.
5. **Snackbar spec**: ink surface, ground text, radius 6, 6 s, a single text action ("Undo"). Placed above the home indicator or tab bar on iOS and bottom-left on web. Used for every reversible change (grade, removal, map edit).
6. **Day group header rule**: the day word is the heading and the date is a separate right-aligned small text. This extends Decision 14 to dates.
7. **No celebration motion**: a level change animates one segment's fill (480 ms) plus one agree-ring pulse, with no confetti, badge or glow.
8. **Live dot token**: 6 px agree-green, 1.2 s opacity pulse, static under reduced motion. Used for AgentActivity only.

## Top 10 examples to save
1. Oura Sleep Health: `617fe7b4-c91a-427b-a0f2-184ee8deb1ed` screens
2. Khan Academy quiz results (level changes): `27314584-b77a-4ad4-bda9-b6b6f6d149eb` screens
3. Base44 Levels: `aa7aea9d-42a2-4900-91fd-9ba2e8e1be19` screens
4. Cofounder skill map and panel: `79463fb7-052d-4a6f-ba53-d59ffe8a4851` screens
5. Khan Academy unit outline: `61b9f0d5-65d9-4e20-85c2-42be857005d8` screens
6. Brilliant path with bottom sheet: `6944afbd-b79f-4247-ad71-6972823ec2fa` screens
7. Apple Health selected bar: `51dd8941-0326-4b0d-8f48-b5fbbcdd3539` screens
8. Duolingo reporting an answer: `d895854a-58fd-4d16-9384-55c08b7373b2` flows
9. Vercel activity history: `a111dca7-48a2-4456-bba7-acec68ff70f0` screens
10. Hims status tile (AgentActivity model): `338ce5a5-d309-4aca-bc4b-b1c12131a7d0` screens

Runners-up: WHOOP levels `625b323d-2f06-4bc4-a916-2b74b112d241`, Uxcel lesson complete `b133afa4-f09c-4997-8dee-4cb2114f9b58`, Cal AI undo `40763f3a-12f4-44f1-8df0-91dfcdf718c5`, Todoist Upcoming `4159b14b-0ff2-4130-8844-616b858a7e78`, Vocabulary widget `01b7b667-ea50-47ef-9e6f-e563030e0b36` (all screens).
