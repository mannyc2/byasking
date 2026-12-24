# Component styling and UX direction from Mobbin

Dec 16, 2026

> SourceList, AddSource, SavedBeats, VersionNotice, ReportCourse, ConsentScreen, step lists and toasts were removed in Wave 8, because no app drew them. What this doc says of them is direction for when one is needed again.

## Summary

The best learning, agent and reading apps mostly confirm the tutor's design system: one ink primary per view, colour only where something is pointed at, serif for what is read, and text-first empty states. Where they disagree with it, they use brand colour on progress, cards for everything, celebration screens and values joined by dots, and this doc keeps our rules in each of those cases. Eight gaps needed a decision because the system had no answer for them. The owner took all eight picks on 16 December, and they are now decisions 15 to 22 in DECISIONS.md.

| Decision | Why it comes up | Decided |
| --- | --- | --- |
| How a wrong answer looks in a session | Brilliant marks a first miss in yellow; we use the conflict strike for both a wrong check and a contradicted premise | No mark on a first miss: the tutor's next caption asks again. The conflict strike stays for graded wrong checks and contradicted premises |
| A danger colour for destructive buttons | Every delete and revoke flow on Mobbin uses a red button, and iOS draws destructive menu rows red | Add a `danger` role in vermillion, used only on the confirm button of something that can't be undone. Menu rows with Undo stay ink |
| An inverse surface for toasts | Undo toasts everywhere are a dark bar over a light page | Add it: ink background, ground-colour text, 6 px radius, toasts only |
| How "selected" looks | Choices, chips and visibility cards need a selected state that isn't a second primary | A 2 px ink ring. The agree ring gains a check glyph so the two never read the same in greyscale |
| Dashed lines | Agents' first drafts used dashes for goals, locked skills and unshared sources | Dashed means the learner's own and nothing else. Goals get a notch, locked skills get muted text, unshared sources get a lock and words |
| Code colours | Syntax colouring floods a scene with hue | Monochrome code by default (weight and grey), so link hues and the focus fill stand out. A coloured theme can come later as a setting |
| iOS chrome | iOS 26 apps use the system tab bar, sheets and grouped lists | Native tab bar, sheets, menus and pickers on iOS; our tokens inside the content |
| The "live" dot for an agent at work | Apps use a green dot, but green is our agree signal | An ink dot that pulses, still under reduced motion |

Every example below is saved in five private Mobbin collections, listed at the end. The full notes per family are in research/mobbin/ in the project folder.

## How the research was done

I ran 113 Mobbin searches across iOS and web, split into five families that match the component plan: session, progress and skills, reading and sources, shell and course, and sign-in and settings. Every description comes from the screens themselves. Each example below links to its Mobbin page, which opens for anyone signed in to your Mobbin team. Mobbin has no terminal apps and no email designs, so the terminal and email notes come from the plan's surface table and first principles, not from examples.

## Direction for every component

Nine rules came up in every family. They apply to all 90 components before any component-specific note below.

1. **One action you can't miss.** Brilliant, Linear and Duolingo each keep exactly one filled button per view. On a phone it is full width, 52 pt high and pinned above the home indicator; on the web it sits at the end of the content or in the page header. Everything else is a text button.
2. **Rows, not cards.** Lists are rows with hairline dividers, 56 px comfortable or 36 px compact. Tiles are used only for a shelf of three or fewer, and a group never sits inside a card.
3. **Serif for what is read.** Titles are serif 34 on the web and 28 on a phone, collapsing into the iOS nav bar on scroll. The sentence that says where something stands ("You'll likely recall this until Friday") is serif and sits above any chart, the way Oura does it.
4. **Grey charts with an ink "now".** Health, Strava and Oura colour every bar in the brand hue. Our bars are ink at 25 percent, today is ink, and a signal hue appears only where the tutor points.
5. **Status is words.** A coloured dot alone never carries state. Ingesting, offline, waiting and failed are each a short sentence, with a form only for agree and conflict.
6. **Undo instead of confirm.** Anything reversible acts at once and shows a toast with Undo: ink bar, 6 px radius, 6 seconds (10 for removals), bottom left on the web and above the tab bar or answer bar on a phone. Confirm dialogs are only for what can't be undone, and they name what is lost.
7. **Values in their own places.** Decision 14 extends to dates and countdowns: the day word is the heading and the date is separate small text; a countdown is a sentence ("You can ask for another link in 24 seconds"), never "(24)" or "00:24".
8. **Quiet motion.** Words fade in over 120 ms each, with the layout reserved so lines never reflow. Focus dims the rest of the stage to 35 percent over 200 ms. A level change fills one segment over 480 ms. There is no confetti, badge, glow or shimmer.
9. **Sentence case everywhere.** Group labels are label 15/500 in sentence case on iOS too, even though iOS convention is uppercase.

**The terminal.** Mobbin has no terminal apps, so these follow the plan's surface table: the session bar is the first line and the answer bar is the prompt; meters are `▰▰▰▱▱`; step dots are `●●●○○`; charts are block characters; maps and timelines are indented trees with box-drawing lines; selected and focused items are in brackets; toasts go to the status line; every action has a key, shown in a footer of key hints.

## Session

Brilliant's lesson screen is the closest model for the whole session: a narrow centred canvas, the picture as the answer surface, and one ink Check at the foot. Claude's iOS composer supplies the answer bar's states, and karaoke readers supply the caption.

### SessionShell, SessionBar, SteerMenu

- **SessionShell.** Desktop: the stage centred at up to 1120 px, the caption under it at 36em, the answer bar on a hairline band at the foot. Phone: the caption sits inside the stage frame at its foot. Inline in claude.ai: a 40 px header with title and Open fullscreen, the stage capped near 360 px.
- **SessionBar.** Close, title, source, step dots, steer and end, with no points or score. Source is a quiet link that opens a sheet of Facts (work, edition, passage). End is a text button that asks once.
- **SteerMenu.** A popover with three rows, "Harder", "Easier" and "Just tell me", each with one grey help line; typing `/` in the answer bar opens it too. The tutor's next caption acknowledges the choice, so it needs no undo.
- Examples: [Brilliant web: lesson shell with one ink Check](https://mobbin.com/screens/a570bb0f-c127-4ecf-8fb9-d66668b353c7), [Speak: the goal in the top bar](https://mobbin.com/screens/dee851e1-458c-4992-ae89-06c3d016a97c), [Mistral: slash menu from the input](https://mobbin.com/screens/59fefe27-6645-4531-af2a-ee30c713fa45), [Raycast iOS: sources sheet](https://mobbin.com/screens/43397bb3-caf7-4faa-b20e-e0ccbab0a579).

### Stage

- **Focus.** When the caption names something, the rest of the scene drops to 35 percent and other edges go to hairline grey over 200 ms. Link hues appear only on the parts the caption names; WRITER's canvas does this with its active path.
- **Pressing a node to answer.** A 2 px ink outline, mirrored as a chip in the answer bar; pressing again deselects. Brilliant's pressed chart bar goes ink while the rest go grey, which is the same rule.
- **Reset.** "Start over" appears only after the learner has changed the stage. Scenes fade in over 320 ms with no skeleton shimmer.
- Examples: [Brilliant web: a bar pressed as the answer](https://mobbin.com/screens/333e9f8a-ac0b-47d3-8887-82f6f13e71db), [WRITER: the focused path, the rest grey](https://mobbin.com/screens/39cd0c63-a965-4b59-ad49-039a5968a19d), [Grammarly: a sentence joined to its margin note](https://mobbin.com/screens/41fb5465-a934-4d4f-89b5-2971f66c7cc7).

### Caption

- **Reveal.** Lay out the whole sentence first, then fade each word in over 120 ms at 250 words a minute, so lines never reflow. A click or Space finishes the reveal; under reduced motion the sentence appears whole.
- **Voices.** `said` is serif 20/1.6. `ask` is serif 600, stepping up to subheading size on desktop. `earlier` is ink at 55 percent and one step smaller. A phone shows only the current beat's words.
- **Linked words.** A 2 px underline in the link hue; hovering one pulses its node once.
- **No moving highlight on the current word.** Every karaoke app fills it, but at 250 wpm it is noise, and fill is kept for attention on the stage.
- Examples: [Brink: word-by-word transcript](https://mobbin.com/screens/8602c3e3-6966-49be-8537-e6368f94fe50), [ElevenReader: current paragraph and Back to current](https://mobbin.com/screens/5c627524-cd63-4845-885a-77c7dace046c), [Speechify: current word in a pill (the thing we don't do)](https://mobbin.com/screens/c3343a61-2e32-4e5d-a061-39cd80573727).

### AnswerBar

- **Parts.** Selection (a removable chip for each pressed node), Field, Send. Placeholder: "Answer, or press part of the picture".
- **Shape.** A 10 px radius field on a hairline border with no shadow. Send is a 36 px ink square with a 6 px radius; its slot is reserved and it fades in only when there is text or a selection, so the bar never shifts.
- **States.** Sending locks the field at 60 percent with a spinner. Sent turns the answer into an own node on the stage. Failed keeps the text, with "Didn't send. Try again" under the field.
- **Keys.** Enter sends, Shift+Enter adds a line, `/` steers, Esc clears the selection.
- Examples: [Claude iOS: Send appears with text](https://mobbin.com/screens/25841e2c-ae18-4bdc-8ac7-c1707513118f), [Claude iOS: empty composer](https://mobbin.com/screens/d1a07a75-0b4c-4653-90dd-e28b0de22a80), [Strut: a selection becomes a composer chip](https://mobbin.com/screens/1301bdca-619b-47d0-b3d3-821a20eab5b2), [Claude design: a canvas element as a chip](https://mobbin.com/screens/1dc4800e-1824-4ab6-a46e-1a582a6221e7).

### ChoiceAnswer and ConfidencePicker

- **ChoiceAnswer.** List rows are 48 px, 6 px radius, serif 18; selected is the 2 px ink ring. On desktop a muted numeral shows the shortcut key, as Duolingo's web lessons do. After grading, the chosen row takes the agree ring or the conflict strike and the caption explains; there is no coloured band across the screen.
- **A first miss.** No mark: the tutor asks again in the next caption (decision 1 in the summary). Brilliant's yellow "Incorrect" card is the alternative.
- **ConfidencePicker.** Three segments, "Guessing", "Fairly sure" and "Sure", 36 px high, with a Skip text button. It appears after a choice and before sending, and never sends anything itself.
- Examples: [Duolingo web: rows with key numbers](https://mobbin.com/screens/a8836fb1-fcfc-4657-8cbf-775a3facb219), [Brilliant web: Here's the answer, with Why](https://mobbin.com/screens/30213eac-1f38-4efe-809f-9eb2d7d33008), [Quizlet: wrong and correct as border forms](https://mobbin.com/screens/4f303c97-3a12-49ee-83ab-97254c04e17b), [Amazon: three-way segmented control](https://mobbin.com/screens/c27ec006-818c-4b3e-b22a-f45f13b4feef).

### StepDots and ReplayBanner

- **StepDots.** 8 px dots in the bar's centre: played beats solid ink, the current beat a 16 px ink pill, future beats hairline rings shown only when the count is known. A bar reads faster but invites scrubbing, which we don't support. Hit areas are 44 px on a phone; arrow keys move between dots; the accessible name is "Beat 3 of 9, played".
- **Replay.** Pressing a played dot replays that beat: the caption plays in the `earlier` voice and the stage restores that beat's focus. A band under the bar says "Replaying step 3" with "Back to now"; Esc also returns, and the answer bar's placeholder becomes "Back to now to answer".
- Examples: [Brilliant iOS: progress dots](https://mobbin.com/screens/ae2e9e8a-5f6c-4a8b-b024-ab31a12d898d), [YouTube: chapters on the scrubber](https://mobbin.com/screens/93e5deab-49c7-4867-b51f-bc279c3baf66), [Lovable: Back to latest](https://mobbin.com/screens/94b4bb69-45ad-4ca0-934b-a03e1e33a880), [Databricks: viewing an older version band](https://mobbin.com/screens/e0b38711-7a76-45ac-a7cd-4ec832bb18b4).

### TutorWaiting and LeaseNotice

- **TutorWaiting** sits in the caption slot. Nothing shows for the first 400 ms, then ink-muted "Thinking" with a slow pulse. After 8 seconds it says "Still thinking. This one is taking longer." with the elapsed time in its own place. Lost connection: "Lost the connection. Your answer is saved." with Try again, retrying by itself behind it. The answer bar stays editable throughout.
- **LeaseNotice** is a band, not a modal: "This session is open on another device." with an ink "Continue here" and a Close. The stage is dimmed and inert until the learner chooses.
- Examples: [Perplexity: Thinking with elapsed time](https://mobbin.com/screens/2460ef6c-5f63-45c8-8f73-8e95f3d904b7), [Alta: reconnecting band](https://mobbin.com/screens/2b00c4b9-d2a6-4a6a-9d95-2aba49348be1).

### LevelChange and FinalCheck

- **LevelChange** is an inline notice above the caption with a Before and After pair in level words. Raised fills one segment and takes the agree ring; lowered stays neutral ink, never vermillion; refused says "Not yet", one reason, and "Try the check".
- **FinalCheck** is the one full step: "Final check" with "Four questions, no hints" in words, the same stage and answer bar without Steer, then Facts (skill, level now, next review) and one ink Done. No confetti or points.
- Examples: [Elevate: Current and Next Up as a labelled pair](https://mobbin.com/screens/810ec22b-6493-466a-83c4-4958bf46d4c9), [Brilliant: completing a lesson](https://mobbin.com/flows/7335ef96-3c0d-4229-b002-ad7d17ae2204), [Duolingo: testing out of a level](https://mobbin.com/flows/fd7ad1ff-360d-4a77-8dee-85506f443b5c).

## Today, progress and skills

Brilliant keeps one action on its home screen, Khan Academy shows level changes as a before and after, Base44 is the best model for a level ladder, and Oura puts a serif sentence above every chart. We take the structure of each and leave out their colour, points and celebration.

### Today: DueReviews, CourseProgress, Due, AgentActivity

- **Order.** AgentActivity (only when an agent is live), DueReviews, CourseProgress rows, then the short SessionSummary. One ink primary on the view: Start when reviews are due, otherwise Resume.
- **DueReviews.** A serif 20 sentence ("6 reviews are due, 2 of them overdue"), up to three skill rows with a Due word on the right, Show all, then a full-width ink Start (48 px web, 52 pt iOS, pinned above the home indicator on a phone). Empty: "Nothing is due. Next review is Thursday." with no button, so Resume becomes the primary.
- **Due** is type, not a pill: Overdue takes the attention highlighter, "Due now" is ink, "Due today" is secondary, later is the day word in small text.
- **CourseProgress.** A row with dividers (a grid of tiles only up to three): serif title, "Next: Meno's paradox", a 4 px ink bar on a grey track, and "12 of 31 skills at target" as its own line rather than a percent beside the bar.
- **AgentActivity.** One line, "Claude Code is tutoring Meno's paradox now", the ink live dot (decision 8), and Watch as a secondary. When the agent finishes it reads "Claude Code finished: 2 levels changed" with See summary until seen. Hims's status tile with a labelled stepper is the model for showing the agent's phase.
- Examples: [Brilliant: path with one primary in a sheet](https://mobbin.com/screens/6944afbd-b79f-4247-ad71-6972823ec2fa), [Brilliant web: course card and Start](https://mobbin.com/screens/45ede6ec-1ebd-498f-9a48-2636087f1be4), [Hims: status tile with stepper](https://mobbin.com/screens/338ce5a5-d309-4aca-bc4b-b1c12131a7d0), [Todoist: Overdue group first, then days](https://mobbin.com/screens/4159b14b-0ff2-4130-8844-616b858a7e78).

### ReviewForecast and RetentionCurve

- **ReviewForecast.** Facts on top (Busiest day, Total), a two-way segment ("2 weeks", "Month"), grey bars at ink 25 percent with today in ink and radius 3 on top corners. Pressing a bar shows a Facts callout joined to it by a 1 px ink rule, as Apple Health does. Phone compact form: a 7-day sparkline under DueReviews. Terminal: `▁▂▅▇▃` with today underlined.
- **RetentionCurve.** The serif sentence first ("You'll likely recall this until Friday"), then a 2 px ink decay line, the target as a labelled 1 px rule, "Now" as a vertical rule with a small radius 3 label, and the next review as a ring where the curve meets the target. Past reviews make a sawtooth. Facts below: Recall now, Next review, Reviews so far. The only colour is the attention fill on the now dot when recall is below target.
- Examples: [Apple Health: selected bar with a rule to the header](https://mobbin.com/screens/51dd8941-0326-4b0d-8f48-b5fbbcdd3539), [Apple Health: weekly bars](https://mobbin.com/screens/92cf868c-3d1c-434b-aba1-ea52a196e03a), [Oura: serif sentence over the chart, today rule](https://mobbin.com/screens/617fe7b4-c91a-427b-a0f2-184ee8deb1ed), [Strava: 12-week trend](https://mobbin.com/screens/5954f4ba-c9bb-4f3a-b2fb-ee51ccd561b0).

### LevelMeter, LevelLadder, MissingEvidence, RaiseLevel

- **LevelMeter.** Five ink segments for levels 1 to 5, level 0 empty; empty segments are ink at 12 percent. The level word sits beside it in UI 15/500, with "Level 3" on its own small line or only in the accessible name. Variants: inline (4 px, row trailing), full (6 px with words under), glyph (16 px, map nodes and widget) and terminal (`▰▰▰▱▱`). A target level shows as a small ink notch above its segment.
- **LevelLadder.** Six rungs as rows with dividers, level 0 at the top. Reached rungs carry "Reached 3 Dec" in small text; the next rung is open and shows MissingEvidence; later rungs are muted text with no padlock, since levels aren't locked, only not reached yet.
- **MissingEvidence.** One line with the gap in words ("2 more checks to reach Independent"), then a checklist: a met row is the agree ring with a check and its evidence link, an unmet row is an empty 1.5 px ink circle with the requirement. Pressing an unmet row offers "Practise this".
- **RaiseLevel.** A secondary "Ask to raise my level" opens a sheet or popover with the tutor's serif reply. Granted: one segment fills over 480 ms with one agree pulse. Refused: "Not yet. Two things are missing.", the MissingEvidence list, and "Practise the first one".
- Examples: [Base44: level ladder with a checklist on the current level](https://mobbin.com/screens/aa7aea9d-42a2-4900-91fd-9ba2e8e1be19), [Khan Academy: skill level changes before and after](https://mobbin.com/screens/27314584-b77a-4ad4-bda9-b6b6f6d149eb), [WHOOP: a requirement on each rung](https://mobbin.com/screens/625b323d-2f06-4bc4-a916-2b74b112d241), [Oura: segmented meter with a word](https://mobbin.com/screens/617fe7b4-c91a-427b-a0f2-184ee8deb1ed).

### SkillMap

- **Two layouts, one model.** A graph on web and iPad, and an indented outline on a phone and in the terminal, ordered by prerequisites with "Needs: Recollection, Elenchus" as a small second line instead of arrows.
- **Node states.** Locked is muted text; in progress is an ink outline with a partial meter; due takes the attention highlighter on the name; at target takes the agree ring; level 5 is a filled ink node. Nodes are outlined labels at radius 6 with no shadow, not cards. Edges are 1 px ink at 30 percent; selecting a node draws its prerequisite chain in ink and fades the rest.
- **Modes.** View opens a side panel or sheet with Facts, MissingEvidence and one primary, as Cofounder does. Placing (during a diagnostic) adds nodes as the tutor places them, with the tested node in the caption's link hue. Editing lets the learner drag prerequisites with an undo toast; a cycle is refused with "That would make Recollection depend on itself."
- Examples: [Cofounder: stage map with a node panel](https://mobbin.com/screens/79463fb7-052d-4a6f-ba53-d59ffe8a4851), [Khan Academy: unit outline with level glyphs](https://mobbin.com/screens/61b9f0d5-65d9-4e20-85c2-42be857005d8), [Jira: dependency graph with zoom](https://mobbin.com/screens/a0c33552-efdb-4cc7-b228-0e86e0c33b7d).

### EvidenceList, Misconceptions, CorrectGrade, HistoryList

- **EvidenceList.** Rows grouped by session, newest first: prompt excerpt in serif 16, the answer, and a state form (agree ring for correct, strike for wrong, dashed own ring with "You changed this", muted "Removed"). The item menu holds Change grade and Remove; each row links back to its stage moment.
- **Misconceptions.** Open and Resolved groups; open rows state the misconception in serif with "Work on this", resolved rows are muted with the date and the check that resolved it.
- **CorrectGrade.** Inline on web, a sheet on iOS, with "It was right", "It was wrong" and "Remove this check" plus an optional Why. It takes effect at once with an Undo toast, and says when a level moves ("This lowers Recollection to Can follow"). The apps we looked at treat a dispute as a bug report with a thank-you toast; ours is the learner's own correction, so it gets Undo instead.
- **HistoryList.** Day groups with the day word as the heading and the date right-aligned on its own, session rows with their checks nested underneath, runs over three collapsed into "4 more checks", filter chips for Course, Skill, Result and dates, and empty days left out.
- Examples: [Duolingo: reporting an answer](https://mobbin.com/flows/d895854a-58fd-4d16-9384-55c08b7373b2), [Cal AI: Undo toast](https://mobbin.com/screens/40763f3a-12f4-44f1-8df0-91dfcdf718c5), [Vercel: history with filters and nested rows](https://mobbin.com/screens/a111dca7-48a2-4456-bba7-acec68ff70f0), [Basecamp: day-grouped timeline](https://mobbin.com/screens/3119c9f0-832e-448d-b750-03e5a806e9f6).

### SessionSummary and DueWidget

- **SessionSummary.** Leads with a serif 26 sentence of what was worked through, then Covered, Struggled (with Work on this), Level changes as before and after meters, Next reviews as Facts, and one ink Continue or Done. A part with nothing in it is left out, so there is never "No change 0". The short form on Today is one sentence with See summary.
- **DueWidget.** Small: the count in serif 34, "reviews due" under it, and "2 overdue" on the highlighter when some are. Medium adds up to three skills with meter glyphs. Nothing due: "Next review Thursday". A Live Activity carries AgentActivity. No mascot, streak or alarm state.
- Examples: [Uxcel: lesson complete as label and value rows](https://mobbin.com/screens/b133afa4-f09c-4997-8dee-4cb2114f9b58), [Khan Academy: results with level changes](https://mobbin.com/screens/bde4e7f8-4344-4aed-ba43-ece6aef67764), [Vocabulary: a serif widget on a neutral ground](https://mobbin.com/screens/01b7b667-ea50-47ef-9e6f-e563030e0b36), [Brilliant: next-lesson widget](https://mobbin.com/screens/a46d4ab2-a163-416b-8943-af2586fe49bd).

## Reading, sources and stage scenes

Fable and Matter set the reader, Perplexity and Elicit set citations, Intercom sets source ingest, and Imprint and Typeform are the closest to our argument map. The main change from all of them: learner marks are never filled, because fill is the tutor's attention.

### Passage and PassageNote

- **Parts.** Root, Ref (the Stephanus number in the left margin, UI 14 grey, tabular figures), Text (serif 20/1.6), Mark, SelectionMenu.
- **Marks.** Tutor links are a 2 px underline in the link hue, offset 3 px. Attention is the highlighter fill. The learner's own highlights and notes are a dashed ink underline.
- **Selection as an answer.** When the beat asks the learner to point at a phrase, the menu over the selection has one ink "Answer with this" and a quiet Adjust, which on a phone opens a sheet with handles as Headway does. The phrase becomes an own mark and the caption goes on; Undo sits in the answer bar for 5 seconds.
- **PassageNote.** Note on the menu opens a one-line field under the paragraph; a saved note is a small own marker beside the Ref.
- Examples: [Fable: stored highlights underlined, the live selection filled](https://mobbin.com/screens/37c599ad-b4f0-469e-825e-6e2e972b6953), [Headway: Adjust highlight sheet](https://mobbin.com/screens/7d16bea4-c2d4-4911-a977-694d1da6c2a8), [Matter: highlight with a pill menu](https://mobbin.com/screens/ee97ab8f-d8de-4f53-8e01-d7f7180ede9f), [Grammarly: margin labels and an anchored popover](https://mobbin.com/screens/70646122-40d6-459d-b7fd-0e60beec93e9).

### Reader

- **Layouts.** Full, or beside the stage at 420 to 480 px on desktop; on a phone, beside becomes a sheet at the medium detent that drags to full. This is Notion's peek model.
- **Contents.** Section title on the left, Stephanus range on the right, the current section on a grey fill.
- **Jump.** One field that takes a reference ("82b") or words; results look like Apple Books search, and the target pulses the attention fill for 480 ms.
- **Margin.** A right column for notes on web, like Matter's Notebook without its yellow side bar; a sheet from the margin marker on a phone.
- **Location** is a Facts pair (Section, Page). Empty: "No notes yet. Select a phrase to add one."
- Examples: [Matter web: reader with a Notebook panel](https://mobbin.com/screens/0fc8ad13-047f-42ed-a2ad-64be71f81f6d), [Apple Books: Contents sheet](https://mobbin.com/screens/f4100da8-5edc-46ba-93bf-a68d2a541c02), [Apple Books: search results](https://mobbin.com/screens/df9458bb-93ae-4866-b225-8d4a0f9e23d4), [Notion: side, centre and full peek](https://mobbin.com/screens/8a6a33e6-ab41-4afb-9e51-dc4f108e39ee).

### Citation and SourcesSheet

- **Citation.** Inline, a small chip after the clause ("Meno 82b" in UI 14 on a grey fill, radius 3); in lists, short title and ref. A source the learner can't open shows a lock glyph and "Not shared".
- **Peek.** Opens after 200 ms of hover or on focus on desktop, on tap on a phone: source title, Facts (Source, Passage), and a serif excerpt with the cited phrase on the attention fill, the Elicit idea of showing evidence in place. One action, "Open in reader".
- **SourcesSheet.** A 400 px side sheet on desktop with one hairline on its left, a bottom sheet with two detents on a phone. Rows: title, Facts (Edition, Translator), and the cited refs as chips, with a typographic initial in place of a favicon.
- Examples: [Perplexity: citation hover card](https://mobbin.com/screens/9bd45c42-abfc-4488-b961-0acfa0a60c0a), [Perplexity: sources panel](https://mobbin.com/screens/fa28b1b4-e249-46f0-a225-087a1c36e00b), [ChatGPT iOS: Sources sheet](https://mobbin.com/screens/57a5fc2b-4f37-4b1b-9006-579e4a3df0c7), [Elicit: the supporting quote marked in the source](https://mobbin.com/screens/a2a5458d-f13d-4700-a0f9-a6be54ba47bd).

### WhyPanel, Provenance, AgentMark

- **WhyPanel.** Claim (serif 20, one sentence), Evidence (passage excerpts with marks in the caption's hues), Sources (citation chips), then Provenance. A popover from a "Why?" text button beside the caption on desktop, a sheet on a phone, inline in the terminal. The reasoning stays behind "How the tutor got here", as Rox does. Instead of a line saying AI can make mistakes, a quiet "This grade is wrong" opens CorrectGrade.
- **Provenance.** A Facts list (Made by, Made on, Model, From source) with relative time in words and the exact time on hover.
- **AgentMark.** An ink outline badge (radius 3, UI 15/500) reading "Claude Code" or "claude.ai" with the product glyph, never a coloured pill.
- Examples: [Rox: claim with collapsed reasoning and a source chip](https://mobbin.com/screens/3f692f59-31ca-4254-8d47-1112661613a1), [Microsoft Copilot: See my thinking](https://mobbin.com/screens/e631b279-cfc4-4c1c-85c9-f06c838b8df2), [Fabric: Info panel as labels over values](https://mobbin.com/screens/9402dc4d-f4c9-482f-9d08-339f74d3d877), [ClickUp: feed that names the automation](https://mobbin.com/screens/3a6160ae-bbc4-4ade-8914-228e7e89f839).

### SourceList and AddSource

- **SourceList row.** Title in serif 20, Facts (Edition, Translator, Licence), then status in words. Ingesting shows a StepList (Fetching, Splitting into passages, Numbering references) with the current step in ink; ready has no badge; failed says what went wrong with Try again; not shared has the lock and words. No coloured dots.
- **AddSource.** One field for a search, a link or a file. The tutor answers with a guess ("I'll add the Perseus Greek text with Lamb's translation"), with an ink "Add it" and a quiet "Choose another". The row joins the list at once in its ingesting state, with no full-screen wait; Remove on a just-added row is the undo.
- Examples: [Intercom: upload with ingest statuses](https://mobbin.com/flows/18712de1-2440-4803-8219-60967dae5874), [StackAI: per-file index status](https://mobbin.com/flows/0fc54d36-bd44-44af-b4cb-f960d7c5f03f), [NotebookLM: add website dialog](https://mobbin.com/screens/7b363f63-caa2-4688-93ed-d72e19d9ae30), [NotebookLM iOS: add source sheet](https://mobbin.com/screens/7eed5bde-49ce-47c2-8a9a-ad778083995e).

### SavedBeats

- Each tile is the scene drawn small on its white stage, the caption's first line in serif, and Facts (Skill, Saved). Tiles sit 24 px apart on the grey ground with no border or shadow; pinned beats form their own row first. A list view gives one row per beat with skill and date in their own columns. Empty: "Beats you save from the stage appear here."
- Examples: [Gamma: library with a grid and list toggle](https://mobbin.com/screens/71a52076-1437-4379-8264-300946eabe22), [Etsy iOS: two-column saved grid](https://mobbin.com/screens/6cc23b9f-c239-4890-898a-1cf44105bcac).

### ArgumentMap, DiagramScene, Timeline, CodeWalk

- **ArgumentMap.** Laid out top to bottom with the conclusion last and premises converging into it, as Typeform's logic view does. Nodes are white, radius 6, hairline border; quoted premises in serif 20. Edges are 1.5 px grey curves with one arrowhead into the conclusion; an attack edge carries the conflict strike at its midpoint; the edge the caption names takes its hue. On a phone the map fits the stage and Fit appears when it's wider. DiagramScene shares the canvas and edges and adds free shapes and labelled regions.
- **Timeline.** Vertical on a phone and in the terminal, horizontal on desktop when the span fits. Event: a dot, the date above as its own value, a serif title. The event the caption names takes its hue. A stretch with an uncertain date is a break in the axis labelled "Date uncertain".
- **CodeWalk.** Atkinson Mono 15, monochrome on a light surface (decision 6). The focused line takes the attention fill and moves with the caption with a 200 ms crossfade; folded code reads "12 lines hidden"; only the marked region is editable. On a phone, code comes as excerpt blocks inside the caption with file and lines as a label row, as Cursor does.
- Examples: [Imprint iOS: learning graph under a caption](https://mobbin.com/screens/2e880805-5294-4777-a1bd-87a434706cf1), [Typeform: branches converging on one node](https://mobbin.com/screens/be7202db-31d0-48ee-8103-40dec781608d), [Figma: boxless mind map](https://mobbin.com/screens/8713f933-59a3-424f-b2a6-9347299667c5), [Shop: vertical timeline](https://mobbin.com/screens/9fede023-cfcc-4a67-a3c4-693f668f0ccf), [Miro: horizontal timeline](https://mobbin.com/screens/0e0bae61-13e4-40e6-a0f3-7d9b37bc06b8), [Cursor iOS: code excerpts inside prose](https://mobbin.com/screens/ca182c85-0169-45a6-a3e3-a01f1bb01d54), [GitHub iOS: focused line](https://mobbin.com/screens/461f9888-304f-4e3f-b0f6-cf1f200dff51).

## Shell, course and shared components

Linear is the model for the shell, lists, toasts and empty states; Graphite and Claude's own connect page for connecting an agent; v0 for sharing; Tines for the command palette. StatedGuess has no precedent on Mobbin, so it stays our own primitive.

### AppShell, Nav, AccountMenu, LiveStatus, PageHeader, Section

- **AppShell.** On web, a 240 px sidebar on the ground grey with Main as a lighter inset surface (1 px rule, radius 6). On iOS, the native TabView with three tabs (decision 7). The session variant drops sidebar and tabs and keeps Exit and LiveStatus.
- **Nav.** Rows with icon and label; the due count sits in its own right column in UI 14, tabular, ink at 60 percent, never red. The selected row is tinted ink at 6 percent. The iOS tab badge is tinted ink.
- **AccountMenu.** The sidebar footer row (avatar, name) opens a popover on web, a sheet on a phone: Settings, Connected agents, Theme, and Sign out last in plain ink.
- **LiveStatus.** Always a word: "Connecting" with a slow pulse, "Live" that hides after 3 seconds in a session, "Offline" with Retry.
- **PageHeader.** Back as a text link with a chevron (never a breadcrumb chain), a serif title (34 web, 28 phone, collapsing into the nav bar on iOS), a description at 36em, at most one ink primary, and a toolbar slot. **Section** is a serif 26 heading with an optional trailing link; sections are separated by 48 px of space, not cards.
- Examples: [Linear: sidebar with counts in their own column](https://mobbin.com/screens/96025326-bf5d-4fa6-a85d-72f002abffe0), [ChatGPT: account row at the sidebar foot](https://mobbin.com/screens/44ae986b-cc6f-412f-a5db-bd13f0842f9c), [Brilliant: three tabs and one Start](https://mobbin.com/screens/8ad69ea6-81ed-4197-863d-ccba9f524a8f), [Meetup: Disconnected with Reconnect](https://mobbin.com/screens/9a6077fe-c60a-4d32-8ce4-743766568e57), [Notion: title, tabs and primary](https://mobbin.com/screens/efba4a5c-d108-4388-9210-12a819599453).

### StartCourse and ConnectAgent

- **StartCourse.** One screen: "What do you want to learn?" in serif, a multi-line serif field, and "Or start from a text". No suggestion chips. On submit the tutor answers with a stated guess revealed at reading pace ("I'll start with Plato's Meno and assume you can follow an argument but haven't met the text"), with Change on the guessed parts and one ink Start. Brilliant profiles learners over many screens; one question and a stated guess is faster and is the product's idea.
- **ConnectAgent.** Choice (Claude Code, claude.ai, Hosted, each with a one-line consequence), numbered Steps, and Status. A command is a light mono block with Copy that reads "Copied" for 2 seconds; no dark terminal. Waiting says "Waiting for Claude Code" beside the current step and moves on by itself, as Graphite does; finished steps get a check and muted text. Connected swaps the steps for Facts (Agent, Connected, Can) and one ink Done. On a phone, claude.ai and Hosted come first and Claude Code offers to send the steps to the learner's computer.
- Examples: [Brilliant: onboarding flow](https://mobbin.com/flows/7ffbd4f0-78d1-49be-bf0d-9c90cac00e8c), [Manus: serif question over one field](https://mobbin.com/screens/957e5b49-2519-43dc-aa02-a8cc43899e59), [Claude: connect your terminal](https://mobbin.com/screens/4e6c7cbe-e04b-4e38-a342-5f63ed88eec2), [Graphite: steps that move on by themselves](https://mobbin.com/screens/d5e25ee0-a30a-4bbe-bc78-e2fb213e811d), [Supabase: choose a client, then commands](https://mobbin.com/screens/901de620-3258-48e6-8692-6a0d1b13bb33).

### CourseHeader, CourseCard, CourseBrowser, FilterBar

- **CourseCard.** A row by default: serif title, one-line description, Facts (Source, Skills, Owner). A tile only for a Continue shelf of up to three. No stock cover art; progress in words ("6 of 12 skills you can do").
- **CourseHeader.** Serif title, the source as an italic serif citation, Facts (Owner, Visibility, Version, Updated), one ink Start or Continue with Share and the item menu quiet.
- **CourseBrowser.** Search as you type, FilterBar, then rows. The heading says it in words ("14 public courses match virtue"). Empty offers to start a course on the term. Loading is three row placeholders at ink 4 percent, no shimmer.
- **FilterBar.** On desktop, one row of facet buttons opening popovers with counts, and active filters as removable chips (radius 6). On a phone, one "Filters, 2 on" button opening a sheet whose footer holds Clear all and an ink "Show 14 courses" that updates live. When filters hide items the list foot says so with Clear filters.
- Examples: [Coursera: filter column and active chip](https://mobbin.com/screens/69ce3b55-5d49-4115-a760-805d564b1db4), [Airbnb: filter sheet with a counted button](https://mobbin.com/screens/730866d9-5638-404f-a006-4864ec88951c), [Insight Timer: serif headings in a filter sheet](https://mobbin.com/screens/f532c0e9-58ed-44c0-9d6e-572b20aeba58), [Linear: hidden by filters](https://mobbin.com/screens/212fda35-366e-4dc0-a1d1-3b679659d6ab).

### ShareCourse, VersionNotice, ItemMenu, ReportCourse, ShareToCourse

- **ShareCourse.** Three options with consequences (Private "Only you", Link only "Anyone with the link can learn from it; it isn't listed", Public "Listed in Browse after review"); the selected one takes the 2 px ink ring, not v0's ink fill, so the view keeps one ink primary. Link and Copy link for the shared options; a rights checkbox required for Public only; the primary reads Save or Publish. Review status as Facts. Going from Public to Private confirms and names the loss ("38 learners will lose access to this version").
- **VersionNotice.** Inline under the course header, never a modal and never mid-session: "A newer version of this course is available", What changed in words, an outline "Switch to version 4" and Later. Switching toasts "Switched to version 4. Your levels carried over" with Undo.
- **ItemMenu** on tutor-made items: headed by the item's own text, then "Why the tutor thinks this", "Not what I meant" (a short reason list in place, then "Thanks. The tutor will ask again") and Remove (acts at once with Undo).
- **ReportCourse.** A sheet of reasons as radio rows, an optional "Tell us more", one ink Send report, then Facts on what happens next.
- **ShareToCourse** (iOS share extension): the source title in serif, "Add to" with the last course preselected, "New course from this", one ink Add, then "Added to Meno. The tutor will read it" closing after 1.5 seconds.
- Examples: [v0: Private, Unlisted, Public with consequences](https://mobbin.com/screens/7f04012c-0c80-46cc-ba70-1b87d3f6681b), [Notion: share popover](https://mobbin.com/screens/96246e2c-bfae-4bc1-807d-769e8b09f1c1), [Apple Messages: an inline dismissible notice](https://mobbin.com/screens/17797b0e-f928-41e5-9ce9-d31c4f009941), [Claude iOS: menu headed by the item](https://mobbin.com/screens/804591d7-8663-44b3-8153-3d7fe91d26b7), [Meta AI: a reason for a wrong answer](https://mobbin.com/screens/f81dd8cf-6c44-495c-9255-fccd96b5d9f7), [Matter: share extension](https://mobbin.com/flows/1f7f30d1-a7a8-4d71-9974-36293a69e54c).

### DataList, EmptyState, ErrorState, Notice, ConfirmDialog, StepUpPrompt

- **DataList.** Comfortable (56 px, two lines) and compact (36 px). Group headers carry their count as its own number. "Show 20 more" at the foot instead of infinite scroll.
- **EmptyState.** Left-aligned text only: a serif subheading, one sentence on what will fill it, at most one action. No illustration or icon above the heading.
- **ErrorState.** Offline, failed and not found keep the shell, name what failed ("Couldn't load your courses"), and offer one ink Try again; offline also says what still works.
- **Notice.** The toast is ink with ground text (decision 3), radius 6, two lines (the action, then the item), Undo on the right; bottom-centre above the tab bar or answer bar on a phone, bottom-left on desktop; 6 seconds, 10 for removals, paused on hover or focus, one at a time, announced politely, and Z triggers Undo. Errors use the same shape with "Couldn't" and Retry.
- **ConfirmDialog.** Only when a loss is permanent or reaches other people; otherwise act and offer Undo. Title names the object ("Delete Meno, Part 1?"), Loss lists what goes, Recovery says it in words, Cancel has focus, and the button repeats the verb and object in the danger role (decision 2). Typing the name only for deleting a public course with learners.
- **StepUpPrompt.** "Confirm it's you", one line naming the action, methods as equal buttons (Passkey, Email link), and the original action continues by itself afterwards.
- Examples: [Linear: empty state](https://mobbin.com/screens/5cc1bd35-b393-4c63-9b86-280b982247e0), [Qantas: offline inside the page](https://mobbin.com/screens/18f77caf-19d5-4199-98b4-a36f34096d23), [Notion Mail: ink toast above the toolbar](https://mobbin.com/screens/10cf09ea-b1cf-42b4-b096-db6e9f37c011), [Meta AI: two-line toast](https://mobbin.com/screens/30cf4541-187a-4638-86c0-22e435a51e4d), [AirOps: confirm that lists the loss](https://mobbin.com/screens/f4e2bee1-3cf3-4c30-b20a-95a192688ed1), [Canva: what you lose and the restore window](https://mobbin.com/screens/f6afc3f1-6840-432d-b0f6-7ccd267feefe), [GitBook: reauthenticate](https://mobbin.com/screens/a25d1396-c170-4cfd-bb17-723a22803f68).

### StatedGuess, KeyHints, CommandLine

- **StatedGuess.** An inline sentence: "I read your example as half knowing." The guessed words carry a dotted ink underline at 40 percent and a quiet Change. Change opens three to five choices in place as a radio row; choosing rewrites the sentence with Undo for 6 seconds. Evernote's inline accept and reject on AI edits is the nearest thing on Mobbin.
- **Kbd** is Atkinson Mono 12, 1 px border at ink 15 percent, radius 3, minimum width 20 px. **KeyHints** is a footer strip of keys with verbs, also shown above the answer bar for a learner's first three sessions.
- **CommandLine.** A Command-K palette in groups (Go to, This course, Session) with shortcuts in their own column and course and skill names in serif; ? opens a shortcut sheet. The terminal's `:` prompt uses the same commands.
- Examples: [Evernote: inline accept and reject](https://mobbin.com/screens/a21943fe-e301-4c9a-a5bb-7518e8bfc1f5), [Tines: palette with a keys footer](https://mobbin.com/screens/4dfb85c6-2603-4587-aa3b-ae572baea5dd), [incident.io: grouped actions](https://mobbin.com/screens/907900ee-1dca-4726-ae50-9e043eecfbe4), [Linear: teaching Command-K](https://mobbin.com/screens/1e783aca-8b8e-4ae5-994d-284a8ddae491).

## Sign-in, consent and settings

Linear is the model for sign-in and settings, Notion's connector consent for agents, Hinge for the age question and Wolt for a deletion with a grace period. Mobbin has no emails, so the two emails come from the design system alone.

### SignInForm, CheckEmail, MagicLinkLanding

- **SignInForm.** A 360 px column with a serif 26 heading, one email field, and one ink "Send sign-in link"; an inline variant with no heading for course pages and the consent screen. Validate on blur and keep what was typed when the server fails. No envelope illustration.
- **CheckEmail.** The address in bold inside a sentence, Open mail (on iOS the primary, 52 pt, pinned above the home indicator), Resend, and Use a different email. The countdown is a sentence ("You can ask for another link in 24 seconds"). "Or type the 6-character code from the email" covers another device and the terminal.
- **MagicLinkLanding.** One component with four states, each with one ink primary: signing in (nothing for 400 ms, then a thin progress line), expired ("Send a new link to" the address, nothing to type), used (go straight in if signed in, otherwise as expired), and other device (the code in mono with "Type this code where you asked to sign in"). Support IDs sit behind Details.
- Examples: [Linear: email step](https://mobbin.com/screens/1681f134-0c3a-4003-93bc-a6f158f0e100), [Linear: check your email with a code](https://mobbin.com/screens/58e57f31-3ff5-4ca3-ac60-a8134e0a40ea), [Reddit iOS: pinned Open Email App](https://mobbin.com/screens/955b0ef3-81be-4601-8a12-54cb7720544d), [Langdock: sent to, try a different email](https://mobbin.com/screens/1280a48c-b864-4c08-8bd7-c5d36dd86e4a), [Jitter: used link (a weak example to improve on)](https://mobbin.com/screens/afbfda33-219a-4d01-b1cd-d25b1289c6ca).

### AgeGate

- Three empty typed fields (day, month, year in the locale's order) on every surface, with no wheel and no preset date, so nothing leads the answer. One serif sentence on why we ask; once valid, "You're 15." and Continue. Blocked is a calm page, "You can't use this yet", with one reason, no retry, no vermillion, and a guardian link where one exists.
- Examples: [Hinge: typed date then a confirm with the age](https://mobbin.com/screens/93227993-16e9-498b-bf60-a2a8c65db09b), [Instagram: age shown live in the label](https://mobbin.com/screens/53db0761-bf57-49ac-989e-f0e6dff4604d).

### ConsentScreen and DeviceCode

- **ConsentScreen.** One 520 px column: Client (name, icon, "Claude Code, made by Anthropic"), Account with Not you, Scopes grouped as "Can read" and "Can change" in plain sentences with a disclosure each and no checkboxes, "Sends you back to" with the host in mono, then an ink Approve and Deny (pinned on a phone). An unverified client adds Notion's unticked "I recognise and trust this address". Re-consent lists only the new scopes. After Deny: "Nothing was shared."
- **DeviceCode.** The terminal shows the address, then the code on its own line, then "Waiting for you to approve", and offers a new code when it expires. The web entry is eight mono boxes in two groups, upper-cased as typed, filled by paste, with an alphabet that leaves out 0, O, 1 and I; a code in the link is prefilled with "Does this match your terminal?". It leads into ConsentScreen. A wrong code gets one line and no shake.
- Examples: [Notion MCP: consent with a trust check](https://mobbin.com/screens/6a542fc1-91ac-44d1-ba25-23cfda9d0a8d), [Slack: can view and can do groups](https://mobbin.com/screens/91532c16-c4c5-44e9-84d3-42a06ce34f47), [HoneyBook via Google: already has some access](https://mobbin.com/screens/15716bb5-f666-4d7b-9dc2-d826e2d16125), [Surfshark: spaced login code](https://mobbin.com/screens/b3c9a733-4f6d-454a-b2df-b28580c36c95).

### Settings, Profile, ConnectedAgents, Tokens, TutorKey

- **Settings.** Web: a 200 px tab list beside a 640 px column, one group of rows per topic with label and description on the left and the control on the right, as Linear does. iOS: the native grouped list at radius 10 with sentence-case group labels. Changes save on commit with an inline "Saved" beside the row for 2 seconds, not a toast and not a Save button.
- **Profile.** Name; email as text with Change (StepUpPrompt, then a link); time zone "Europe/London, guessed from this device" with Change, and a one-line offer when the device's zone differs.
- **ConnectedAgents.** A row per client with Facts (Can, Last used, Connected) and Revoke as a text button that acts at once with an 8-second Undo. Empty is one sentence with a link to setup.
- **CopyField.** Mono value, middle-truncated when narrow, with Copy that reads "Copied" for 2 seconds; a secret variant masks it with Reveal.
- **Tokens.** A new token is shown once in a dialog whose Done enables after Copy or "I've saved it". Rows show Facts (Ends in, Created, Last used). Revoke confirms that scripts stop at once, with no undo.
- **TutorKey.** A secret field and Save that checks the key live; saved, it becomes Facts (Key ending, Added, Last used) with Replace and Remove; a failed check gives the provider's reason in plain words.
- Examples: [Linear: profile as one group](https://mobbin.com/screens/a4e7fb71-dd94-4c1d-a5af-f032e03a10a9), [Quizlet iOS: grouped settings](https://mobbin.com/screens/1236ca30-9791-4951-a7fc-c4dc9f19df3b), [Asana: authorised apps with last activity](https://mobbin.com/screens/46a31db6-c293-4a8e-9d66-eeba5b234c29), [Ferndesk: a key shown once](https://mobbin.com/screens/ebe079c2-7b78-47f8-9cb0-877693af69f5), [Chatbase: a masked key in a list](https://mobbin.com/screens/e981633b-5d34-4862-9fde-b2f2bb1c6b8e).

### DataExport, DeleteAccount, Nudges, Appearance

- **DataExport.** One row through four states: idle ("Download everything: courses, answers, grades, reviews" with Prepare), preparing ("We'll email you when it's ready"), ready (Facts for Size and Link works until, with Download) and expired (Prepare again). No range picker.
- **DeleteAccount.** Consequences as a serif list of what goes and what stays, ending with an offer to export; StepUpPrompt; type your email with a single danger primary; then scheduled: "Your account will be deleted on 30 January 2027" with "Keep my account", the same line in a band on every page, and an email.
- **Nudges.** A switch "Remind me when reviews are due" that reveals Time (native picker on iOS, typed on web) and Channel (Email or Push; Push asks the system for permission). A preview line: "One message at 8:00 on days you have reviews due."
- **Appearance.** Theme as three thumbnails drawn from real tokens (Light by default), the selected one with a 2 px ink ring. Reading pace as a 150 to 400 slider written in words ("250 words a minute") with marks at Slower, Usual and Faster, and a live caption preview while focused. Reduced motion follows the device and links to the system setting.
- Examples: [Claude: export with the expiry up front](https://mobbin.com/screens/bbabc6b5-8534-45d8-bdca-a19c9aa6863c), [Wolt: delete with a grace period](https://mobbin.com/flows/7c0b42e3-7885-4bf9-a688-e6cdebb7ef58), [Duolingo: consequences and a delayed button](https://mobbin.com/flows/4aee5b62-da7c-47df-9005-33e4ecca70fb), [ABY Journal: switch with a time chip](https://mobbin.com/screens/16fa43c7-a79a-4174-b261-1ff646780a20), [Apple Books: themes over live text](https://mobbin.com/screens/cc838afb-2032-48bf-abec-4ae15e284f0c), [Speechify: words per minute](https://mobbin.com/screens/02cb315d-e22d-48bd-a71a-71d7308485a6), [Cal.com: theme thumbnails](https://mobbin.com/screens/f561880a-1845-4179-904d-3c3aa8941090).

### MagicLinkEmail and NudgeEmail

- **MagicLinkEmail.** A 560 px panel in #FCFCFD on #F4F5F7, ink text, one 48 px ink button at radius 6 with the plain link under it, no images, and a plain-text part. Subject "Your sign-in link". Body: "It works once and expires at 14:05, in 15 minutes", the code in mono, and "If you didn't ask for this, ignore it."
- **NudgeEmail.** Subject "3 reviews are due today". One serif line per course ("Meno: 2 ideas to revisit, about 4 minutes") and an ink "Start reviewing". The footer says why it came and links to change the time or stop, with one-click unsubscribe.

## Where the design system should change

The first group is decided: the owner took all eight picks on 16 December. They are decisions 15 to 22 in DECISIONS.md, and the design system's tokens and primitives now carry them (a `danger` button and tokens, inverse tokens for toasts, a selected node ring, the check on the agree ring, and monochrome code). The other groups are still proposals for DECISIONS.md; they came up in two or more families and need only a yes.

### Decided on 16 December

- **Danger role.** A vermillion fill used only for the confirm button of an irreversible action (delete account, revoke a token, delete a public course). Menu rows for actions with Undo stay ink.
- **Inverse surface.** Ink with ground text, for toasts only.
- **Selected.** A 2 px ink ring everywhere (choices, theme thumbnails, share options, pressed nodes). The agree ring gains a check glyph so it never reads as selected.
- **Dashed means own, and only own.** A target level gets a notch, locked skills are muted text, unshared sources get a lock and "Not shared", failed sources get words and Try again, empty states are a sentence. None of them dashed.
- **Code is monochrome** by default, with weight for keywords and grey for comments; a coloured theme is an option.
- **Native iOS chrome.** TabView, sheets, menus and pickers from the system, with our type, colour and radii inside them.
- **Live dot** is 6 px ink with a 1.2 s pulse, static under reduced motion.
- **No mark on a first miss.** The conflict strike is for graded wrong checks and contradicted premises only.

### New primitives

- **LevelMeter.** Five ink segments, level 0 empty, in inline, full, glyph and terminal variants.
- **Peek.** A hover-intent popover on desktop and a tap popover or sheet on a phone, shared by citations, margin notes and Why.
- **Sheet and SidePanel.** A sheet with medium and large detents, and a 400 to 480 px side panel, composed by the reader beside layout, the sources sheet, the Why panel and the skill map panel.
- **Band.** A full-width line under the session bar for replay, another device and lost connection, so the session never needs a modal.
- **StepList.** Current step in ink, later steps grey, finished steps a check with muted text, a failed step in words with Try again. Used for source ingest, ConnectAgent and agent activity.
- **Kbd and Command.** Kbd is Atkinson Mono 12 with a 1 px border at ink 15 percent and radius 3. Command is a light mono block with Copy.
- **Toast.** The inverse surface, radius 6, two lines, Undo, 6 seconds (10 for removals), one at a time, above the tab bar or answer bar on a phone and bottom-left on desktop.
- **Notice.** Ink text, a small glyph and a 1 px border at ink 20 percent, for shown-once keys, redirect warnings and grace periods. No amber or yellow fill, since amber is a link hue and yellow is attention.

### Tokens

- **Reveal motion.** Each word fades in over 120 ms at reading pace with the layout reserved; instant on click and under reduced motion.
- **Focus dim.** Parts the caption doesn't name drop to 35 percent.
- **Earlier caption.** Ink at 55 percent, one step smaller.
- **Charts.** Line 2 px ink, grid 1 px ink at 8 percent, target a labelled 1 px rule, now a 1 px rule with a radius 3 label, bars ink at 25 percent with today in ink.
- **Counts.** Their own column, UI 14, tabular numerals, ink at 60 percent; the iOS badge tinted ink.
- **Chips** use radius 6, not full pills.

### Rules

- **Learner marks are never filled.** Fill is the tutor's attention.
- **Status is words.** A coloured dot never stands alone.
- **Values in their own places** extends to dates and countdowns: the day word is the heading and the date sits apart; a countdown is a sentence ("in 24 seconds").
- **Codes, tokens, keys and hosts are code**, so they are set in mono; nothing else is.
- **Sentence-case group labels** on iOS too, overriding the platform's uppercase.
- **Undo instead of confirm** for anything reversible; confirm only for permanent loss or loss to other people.
- **Settings save on commit** with an inline "Saved".
- **Progress views open with a serif sentence**, as a named part (Progress.Headline).
- **No celebration.** A level change fills one segment over 480 ms with one agree pulse; no confetti, badges or glow.
- **Empty and error states are left-aligned text** with at most one action, and keep the shell.

## Mobbin collections and sources

Every example linked above is saved in five private collections in your Mobbin team, 169 screens and flows in all.

- [Socratic tutor: session](https://mobbin.com/collections/59c9e100-4bf7-48e8-9df0-ea1c002caeed/mobile/screens), 29 items
- [Socratic tutor: progress and skills](https://mobbin.com/collections/f44c460a-a990-49a8-8c48-228d1126e67c/mobile/screens), 27 items
- [Socratic tutor: reading and sources](https://mobbin.com/collections/356eb2a2-82ce-4bac-a45a-122a2a87073e/mobile/screens), 33 items
- [Socratic tutor: shell, course and shared](https://mobbin.com/collections/70e48066-a281-41fa-8704-6f0a4df0ec54/mobile/screens), 45 items
- [Socratic tutor: sign-in and settings](https://mobbin.com/collections/2b176571-cd61-45a1-bebd-3db46846054b/mobile/screens), 35 items

The full notes for each family, with every pattern seen, the tensions with our rules and more examples, are in the project folder under research/mobbin: session.md, progress.md, reading.md, shell-course.md and auth-settings.md.

Gaps: StatedGuess has no precedent on Mobbin, share extensions are thin (Matter is the only good one), Mobbin has no emails, and it has no terminal interfaces, so the terminal direction follows from the other surfaces.
