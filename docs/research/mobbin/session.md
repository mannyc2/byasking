# Session components: Mobbin research

22 searches across iOS and web: Brilliant, Duolingo, Speak, Elevate, Quizlet, Claude, ChatGPT, Perplexity, karaoke readers (Brink, ElevenReader, Speechify), chapter players (YouTube, Digg), version-history tools (Lovable, Databricks), and canvas tools (WRITER, Twenty). Every description below comes from the screenshots themselves.

---

## 1. SessionShell, SessionBar, SteerMenu

**Pattern**
- **Desktop (Brilliant web):** the lesson sits in a narrow centred column, about a third of a 1280 viewport. Above it is a 56 px top bar holding three things: close (×) at the far left, the progress bar in the middle third, and a score at the far right. The foot is a full-width band with a hairline top edge and one centred ink pill ("Check"). Nothing else is chrome. A second layout seen in Claude's design tool and in ChatGPT research puts the conversation in a left rail and the canvas on the right. That works only because those apps have a chat. We don't.
- **Phone (Brilliant iOS, Speak):** × at the top left, then progress, then a right-side affordance. The prompt sits under the bar in 17 pt with a bold lead-in ("**Find a solution.** A solution is…"). The interactive picture is centred. The action sits 16 pt above the home indicator, either as a full-width 52 pt pill or as a bottom sheet that rises for feedback. Speak puts the scenario goal in a pill in the top bar ("Ask the waiter for the menu", with a chevron to expand). That pill is the closest match we found to a SessionBar title.
- **Source citation:** Perplexity, Comet and Google AI Mode cite sources as small grey chips after the claim ("morningstar +2"). Opera and Raycast list sources in a sheet with numbered rows: title, then domain under it in grey.
- **Steer and slash menus (Mistral, Tana, Tines):**
  - Mistral and WRITER open a 200 px popover anchored to the input. Rows are icon + label, about 32 px high, with a chevron for submenus.
  - Tines adds a footer of key hints ("Navigate ↑↓, Select ↵, Close esc").
  - Mistral's placeholder teaches the trigger: "Type / for quick access".

**Direction for us**
- **SessionShell** is a layout primitive with `surface` as data: `desktop | phone | inline | terminal`.
  - Desktop: SessionBar at the top. The Stage centred at max 1120. The Caption under the stage at a 36em measure. AnswerBar pinned to the foot on a hairline band with ground behind it, not a card.
  - Phone: the stage takes the full width. The Caption sits at the stage's foot inside the stage frame, so the picture and the words stay one unit, as in Coursera's caption over video. AnswerBar sits above the home indicator.
  - Inline (claude.ai): no SessionBar chrome. A single 40 px header row has the title and an expand control. Stage height is capped at about 360 px and the caption sits under it.
  - Terminal: the bar is the first line. The stage and caption follow as plain blocks. The AnswerBar is the prompt line.
- **SessionBar** parts are `Close`, `Title`, `Source`, `StepDots`, `Steer`, `End`.
  - Title is in UI label 15/500.
  - Source is a quiet link ("Meno, Perseus edition") that opens a sheet laid out like Raycast's: work title, edition, passage reference, each as a Facts row.
  - On the phone, Source folds into the title's disclosure, Speak-style.
  - `End` is a text button, never primary. Ending asks once: "End the session? Your progress so far is kept."
- **SteerMenu** is a popover from a "Steer" ghost button. It has three rows: "Harder", "Easier", "Just tell me". Each row gives the label and one line of grey help ("Skip the questions and explain").
  - Keyboard: `/` in the AnswerBar opens the same menu, with the hint "Type / to steer" in the placeholder after the first beat.
  - On press the menu closes. The choice appears as a transient own-state chip on the stage ("You asked: easier"). The tutor's next caption acknowledges it.
  - There is no undo. Press again to steer back.

**Examples**
- [Brilliant web: lesson shell, single ink Check](https://mobbin.com/screens/a570bb0f-c127-4ecf-8fb9-d66668b353c7) `id: a570bb0f-c127-4ecf-8fb9-d66668b353c7 screens`
- [Speak: goal pill in top bar, tutor words card](https://mobbin.com/screens/dee851e1-458c-4992-ae89-06c3d016a97c) `id: dee851e1-458c-4992-ae89-06c3d016a97c screens`
- [Mistral: slash popover under the input](https://mobbin.com/screens/59fefe27-6645-4531-af2a-ee30c713fa45) `id: 59fefe27-6645-4531-af2a-ee30c713fa45 screens`
- [Raycast iOS: sources sheet, title over domain](https://mobbin.com/screens/43397bb3-caf7-4faa-b20e-e0ccbab0a579) `id: 43397bb3-caf7-4faa-b20e-e0ccbab0a579 screens`

**Tension:** Brilliant and Duolingo put a score or XP counter in the bar. My pick is to leave it out. The bar carries where you are and what you're reading, not points.

---

## 2. Stage (and the lesson canvas with words under it)

**Pattern**
- **Brilliant (iOS and web): the picture is the answer surface.**
  - Pressing a bar in the chart selects it: it fills ink-navy and a small check appears above it. The other bars go pale grey.
  - A "Start over" text button with a ↺ icon sits at the stage's bottom right.
  - The prompt sits above the picture, and the feedback slides up under it.
- **Passage stages:**
  - Grammarly highlights one sentence with a lavender fill. A margin note ("Cite paraphrased idea") is joined to it by a dot and a hairline in the left gutter.
  - Dovetail highlights several passages in the same fill.
- **Code stages:**
  - GitHub iOS marks the focused line with a full-width pale-yellow band; line numbers are grey.
  - Mimo marks the line with a grey band and slides a sheet up from below for the explanation.
- **Diagram stages:**
  - WRITER's blueprint colours the active path teal and keeps every other edge hairline grey.
  - Twenty gives the selected node a blue ring and ghosts the empty branches to about 30% opacity.

**Direction for us**
- **Stage parts:** `Stage.Frame`, `Stage.Scene` (kind as data: `argumentMap | passage | timeline | codeWalk | diagram | artifact`), `Stage.Node`, `Stage.Edge`, `Stage.Focus`, `Stage.Reset`.
- **Focus:** non-focused nodes drop to 35% opacity over 200 ms. Edges into the focused node keep full ink. Edges elsewhere go to hairline grey (WRITER's move). Link hues (link1–3) appear only on the focused parts that the caption names.
- **Passage:** serif 20/1.6. The attention state is a highlighter fill behind the words (yellow, per our states), not lavender. A link-hue underline ties a phrase to a caption word.
- **Code walk:** full-width line band. Attention is yellow and the current line is ink at 6%. Atkinson Mono. Line numbers in ink-muted.
- **Pressing a node** selects it: solid 2 px ink outline, with a selection chip mirrored in the AnswerBar (see 4). Pressing again deselects it.
- **Reset** (a "Start over" text button, bottom right) appears only when the learner has changed the stage.
- **Empty and loading:** the stage frame holds its size. The scene fades in at 320 ms. There are no skeleton shimmers; TutorWaiting owns that.

**Examples**
- [Brilliant web: chart bar pressed as the answer](https://mobbin.com/screens/333e9f8a-ac0b-47d3-8887-82f6f13e71db) `id: 333e9f8a-ac0b-47d3-8887-82f6f13e71db screens`
- [Grammarly: highlighted sentence plus margin note](https://mobbin.com/screens/41fb5465-a934-4d4f-89b5-2971f66c7cc7) `id: 41fb5465-a934-4d4f-89b5-2971f66c7cc7 screens`
- [GitHub iOS: focused code line band](https://mobbin.com/screens/461f9888-304f-4e3f-b0f6-cf1f200dff51) `id: 461f9888-304f-4e3f-b0f6-cf1f200dff51 screens`
- [WRITER: active path coloured, rest grey](https://mobbin.com/screens/39cd0c63-a965-4b59-ad49-039a5968a19d) `id: 39cd0c63-a965-4b59-ad49-039a5968a19d screens`

**Tension:** Brilliant uses several saturated hues per chart (yellow, pink, lilac, navy). Our "hue only where the tutor points" rule is stricter, and I'd keep it. Brilliant's own selected state is ink-navy with the rest greyed, which is our rule anyway.

---

## 3. Caption

**Pattern**
- **Brink:** a dark karaoke transcript. The current sentence is bright white serif, and inside it the words not yet spoken stay dim ("runs into **a** kind of a"). Past lines are at about 40%.
- **ElevenReader:** the current paragraph gets a pale-green band and the current word a stronger green. When you scroll away, a dark "Back to current" pill floats above the text.
- **Speechify:** the current word sits in a lavender pill.
- **Spotify Read Along:** past lines fade out as they scroll up.
- **Speak:** the tutor's line sits in a frosted card with three small icon buttons (hide text, translate, replay audio).

**Direction for us**
- **Caption parts:** `Caption.Root` (voice as data: `said | ask | earlier`), `Caption.Words`, `Caption.Link` (the hued span).
- **Layout:** lay out the whole utterance at once and reveal the words in order at 250 wpm, by opacity from 0 to 1 over 120 ms each. Lines never reflow, which is Brink's trick of keeping unspoken words in place.
- **Voices:**
  - `said`: serif reading 20/1.6, ink.
  - `ask`: the Socratic question, serif 600 weight. On desktop it steps up to the subheading size. It never gets a coloured box.
  - `earlier`: ink at 55%, at reading size minus 2.
- **Controls:**
  - Clicking the caption, or pressing Space, completes the reveal instantly.
  - With reduced motion, the whole caption appears at once.
  - Linked words get a 2 px underline in their link hue. Hovering one pulses its node's outline once, for 200 ms.
- **Phone:** show only the current beat's words (see 6). Past beats are reached through StepDots, not by scrolling.

**Examples**
- [Brink: current sentence bright, unspoken words dim](https://mobbin.com/screens/8602c3e3-6966-49be-8537-e6368f94fe50) `id: 8602c3e3-6966-49be-8537-e6368f94fe50 screens`
- [ElevenReader: current word, "Back to current" pill](https://mobbin.com/screens/5c627524-cd63-4845-885a-77c7dace046c) `id: 5c627524-cd63-4845-885a-77c7dace046c screens`
- [Speechify: current-word pill](https://mobbin.com/screens/c3343a61-2e32-4e5d-a061-39cd80573727) `id: c3343a61-2e32-4e5d-a061-39cd80573727 screens`

**Tension:** every karaoke app highlights the current word with a fill. My pick is no fill. At 250 wpm a moving highlight is noise, and the reveal edge already marks your place. The highlighter fill is reserved for the attention state on the stage.

---

## 4. AnswerBar

**Pattern**
- **Claude iOS shows all our states in one component:**
  - Empty: placeholder "Reply to Claude", with a mic button and an ink voice button.
  - Typing: the right button swaps to a filled orange ↑ send circle.
  - Streaming: the button becomes a stop square.
  - The composer is a 20 px-radius card with + at the left and a model chip.
- **ChatGPT** shows a "Transcribing" spinner inside the field while it works.
- **Selection chips:**
  - Strut: highlight a passage and a grey chip with the passage name appears inside the composer above the field.
  - Claude's design tool: select an element on the canvas and the composer shows a removable chip ("Just asmobbin ×") under a pale banner, "Submit your changes when ready".
  - Telegram and X: a reply-to preview with a × sits above the field.
- **Disabled send:** Brilliant's Check is a pale grey disabled pill until something is selected, then turns ink.

**Direction for us**
- **AnswerBar parts:** `AnswerBar.Root` (state: `empty | typing | sending | sent | failed`), `AnswerBar.Selection` (a chip per pressed node: node label in UI small, × to clear), `AnswerBar.Field`, `AnswerBar.Send`.
- **Container:** a 10 px radius field on a 1 px hairline border, with no shadow.
- **Send:** a 36 px square, 6 px radius, ink, with ↑. It shows only when there is text or a selection. When empty, no button shows at all, so the bar visibly "only waits". The placeholder reads "Answer, or press part of the picture".
- **Sending:** the send button becomes a 16 px spinner, and the field locks at 60% opacity.
- **Sent:** the text clears, and the answer appears on the stage as an own node (dashed ink) with a 200 ms settle.
- **Failed:** the text is restored with a one-line row under the field in vermillion small, "Didn't send. Try again", where "Try again" is a text button. Nothing is lost.
- **Keyboard:** Enter sends, Shift+Enter adds a new line, `/` opens SteerMenu, and Esc clears the selection.

**Examples**
- [Claude iOS: send appears only with text](https://mobbin.com/screens/25841e2c-ae18-4bdc-8ac7-c1707513118f) `id: 25841e2c-ae18-4bdc-8ac7-c1707513118f screens`
- [Claude iOS: empty state, voice button](https://mobbin.com/screens/d1a07a75-0b4c-4653-90dd-e28b0de22a80) `id: d1a07a75-0b4c-4653-90dd-e28b0de22a80 screens`
- [Strut: highlighted passage becomes composer chip](https://mobbin.com/screens/1301bdca-619b-47d0-b3d3-821a20eab5b2) `id: 1301bdca-619b-47d0-b3d3-821a20eab5b2 screens`
- [Claude design: canvas selection chip in composer](https://mobbin.com/screens/1dc4800e-1824-4ab6-a46e-1a582a6221e7) `id: 1dc4800e-1824-4ab6-a46e-1a582a6221e7 screens`

**Tension:**
- Claude and ChatGPT use pillowy 20 px+ containers and a round accent send button. I'd keep our 10/6 px radii and ink.
- Brilliant keeps a disabled Check visible. Hiding the send entirely is stronger for "only waits", but it shifts the layout. My pick is to reserve the slot and fade the button in.

---

## 5. ChoiceAnswer, ConfidencePicker

**Pattern**
- **Duolingo:**
  - Options are full-width 48 pt rows with 2 pt borders and 3D bottoms.
  - Selected is a blue fill plus a blue border.
  - On the web, number keys 1–3 are shown inside each row.
  - Skip (ghost) is at the left and Check (green) at the right.
- **Feedback:**
  - Duolingo floods the whole bottom band green or red, with an uppercase CONTINUE.
  - Nibble expands the correct option to show the explanation inside it.
  - Quizlet gives a wrong pick an orange solid border and shows the correct answer with a **dashed** green border.
  - Brilliant web's wrong answer is a yellow card, "Incorrect.", with ink "Try again" and secondary "See answer", not red.
- **Confidence-style scales:**
  - Open: five 40 pt circles numbered 1–5, with end labels.
  - Amazon: three-way segmented rows (Narrow, Average, Wide) with a teal selected border.
  - Preply: an "I don't know" chip as the opt-out.

**Direction for us**
- **ChoiceAnswer** has two placements, as data: `onStage` or `list`.
  - `onStage`: the options are stage nodes, so pressing one selects it with the ink ring.
  - `list`: rows of 48 px, 6 px radius, hairline border, serif 18 for the option text. Selected is a 2 px ink border. Keys 1–n are shown as a small muted numeral at the left on desktop only.
- **After grading:** the chosen row takes agree (solid bluish-green ring) or conflict (vermillion strike). The tutor's caption explains why. There is no green or red band.
- **ConfidencePicker:** a 3-segment control ("Guessing", "Fairly sure", "Sure") on a hairline track, 36 px high, with ink fill on the selected segment. A "Skip" text button sits to the right. It appears after an answer is chosen and before it is sent, it is never required, and choosing one doesn't send.

**Examples**
- [Brilliant web: "Here's the answer" with Why? and Skip explanation](https://mobbin.com/screens/30213eac-1f38-4efe-809f-9eb2d7d33008) `id: 30213eac-1f38-4efe-809f-9eb2d7d33008 screens`. The yellow "Incorrect." screen is the same lesson; search "Brilliant web incorrect" to find it.
- [Duolingo web: numbered options, Skip and Check](https://mobbin.com/screens/a8836fb1-fcfc-4657-8cbf-775a3facb219) `id: a8836fb1-fcfc-4657-8cbf-775a3facb219 screens`
- [Quizlet: wrong solid, correct dashed](https://mobbin.com/screens/4f303c97-3a12-49ee-83ab-97254c04e17b) `id: 4f303c97-3a12-49ee-83ab-97254c04e17b screens`
- [Amazon: three-way segmented picker](https://mobbin.com/screens/c27ec006-818c-4b3e-b22a-f45f13b4feef) `id: c27ec006-818c-4b3e-b22a-f45f13b4feef screens`

**Tension:**
- Quizlet uses dashed borders for "the right answer". We use dashed for "own", so we never dash a tutor-supplied answer.
- Brilliant's yellow for wrong is closer to Socratic intent ("look again") than red. Consider using attention, not conflict, for a first wrong try, and conflict only when the learner's claim contradicts something on the stage.

---

## 6. StepDots

**Pattern**
- **Brilliant** combines a long fill bar for the current section with 3–4 small grey dots for the sections still to come.
- **Duolingo** uses one thick rounded bar.
- **Digg** puts story-style segments at the top of its player and a chapter list under it, with the current row in a lighter fill and timestamps right-aligned.
- **YouTube** has red ticks on the scrubber where chapters break, plus a chapter sheet with the current chapter on a grey row.
- **SiriusXM** marks the current segment in accent text with an equaliser glyph.

**Direction for us**
- **Layout:** StepDots is a row of 8 px dots, 8 px apart, in the SessionBar centre.
  - Played beats: solid ink.
  - Current beat: a 16 px ink pill.
  - Future beats: hairline rings, shown only when the count is known.
- **Pressing a played dot** replays that beat. The caption plays in the `earlier` voice, the stage restores that beat's focus, and ReplayBanner appears.
- **Accessibility:**
  - Hover or long-press shows a tooltip with the beat's first five words.
  - Accessible name: "Beat 3 of 9, played".
  - Arrow keys move between dots.
- **Phone:** dots only, no list. The caption shows only the current beat.
- **Terminal:** `●●●○○` with `[` and `]` to step.

**Examples**
- [Brilliant iOS: fill bar plus upcoming dots](https://mobbin.com/screens/ae2e9e8a-5f6c-4a8b-b024-ab31a12d898d) `id: ae2e9e8a-5f6c-4a8b-b024-ab31a12d898d screens`
- [Digg: segments plus chapter list](https://mobbin.com/screens/1855d882-66a2-4247-a138-96271580bfa3) `id: 1855d882-66a2-4247-a138-96271580bfa3 screens`
- [YouTube: chapter ticks plus sheet](https://mobbin.com/screens/93e5deab-49c7-4867-b51f-bc279c3baf66) `id: 93e5deab-49c7-4867-b51f-bc279c3baf66 screens`

**Tension:** a filled bar reads faster than dots for progress. But dots are pressable targets, and a bar invites scrubbing, which we don't support. My pick is dots, with 44 px hit areas on the phone.

---

## 7. TutorWaiting, LeaseNotice, ReplayBanner

**Pattern**
- **Thinking states:**
  - Perplexity shows "Thinking" in accent with the elapsed time ("5s") right-aligned, above a step line ("Reviewing the screenshot…").
  - Copilot shimmers the text "Searching the web".
  - Contra and Claude replace the send button with a Stop button.
  - Dovetail says "Feel free to navigate away, we'll notify you".
- **Lost connection:**
  - Alta shows an inline pale-red banner: "Network offline. Reconnecting… No messages can be received or sent for now."
  - Particle shows an orange pill toast over the header.
- **Session lease:** Revolut uses a modal countdown ring ("Your session will expire soon", with Keep session and Logout). It is heavy.
- **Replay:**
  - Lovable's top bar has "← Back to latest" at the left and "Viewing: Add dark mode toggle" as a chip in the centre.
  - Databricks shows a thin full-width tinted band: "You are viewing a version from Jul 17… Exit".

**Direction for us**
- **TutorWaiting** sits in the caption slot, so the words appear where the words will be. It has three states, as data:
  - `waiting`: "Thinking" in ink-muted, with a 3-dot pulse at 480 ms. Shown after 400 ms only, so fast replies never flash it.
  - `slow` (after 8 s): "Still thinking. This one is taking longer." The elapsed seconds are shown as their own value at the right.
  - `lost`: "Lost the connection. Your answer is saved." with an ink "Try again" button. Automatic retries run behind it.

  The AnswerBar stays editable throughout.
- **LeaseNotice:** an inline band under the SessionBar, never a modal: "This session is open on another device." It has two buttons, "Continue here" (ink, takes the lease) and "Close". The stage dims to 50% and is inert until the learner chooses.
- **ReplayBanner:** the same band slot, with a ground-tinted fill. The text reads "Replaying step 3", with "Back to now" (ink) at the right. Esc also returns. The banner replaces the AnswerBar's placeholder ("Back to now to answer") so nobody answers an old beat.

**Examples**
- [Perplexity web: Thinking with elapsed time](https://mobbin.com/screens/2460ef6c-5f63-45c8-8f73-8e95f3d904b7) `id: 2460ef6c-5f63-45c8-8f73-8e95f3d904b7 screens`
- [Alta: inline reconnecting banner](https://mobbin.com/screens/2b00c4b9-d2a6-4a6a-9d95-2aba49348be1) `id: 2b00c4b9-d2a6-4a6a-9d95-2aba49348be1 screens`
- [Lovable: Back to latest and Viewing chip](https://mobbin.com/screens/94b4bb69-45ad-4ca0-934b-a03e1e33a880) `id: 94b4bb69-45ad-4ca0-934b-a03e1e33a880 screens`
- [Databricks: thin viewing-version band](https://mobbin.com/screens/e0b38711-7a76-45ac-a7cd-4ec832bb18b4) `id: e0b38711-7a76-45ac-a7cd-4ec832bb18b4 screens`

**Tension:**
- Copilot's shimmer text and Perplexity's accent "Thinking" both add hue or glow. Ours stays ink-muted.
- Revolut's modal is the opposite of our calm surfaces, so I'd use bands.

---

## 8. LevelChange, FinalCheck

**Pattern**
- **Elevate's post-game screen** gives a difficulty block with "Current 72" at the left and "Next Up 74" at the right, as two large numerals with labels, and a "+2" gauge between them. An accuracy row of dots follows, with a × for each miss.
- **Elevate's explainer** says difficulty "changes after each game based on your performance".
- **Duolingo's "Jump here?"** skip-level flow is a gated test with a hearts limit ("Careful! You can only make 1 more mistake"), followed by a celebration with three stat tiles.
- **Brilliant's "Lesson complete!"** is a bold 34 pt headline, one grey line, and one ink Continue.

**Direction for us**
- **LevelChange** is an inline notice anchored above the caption, not a full screen. It has three variants, as data: `raised | lowered | refused`.
  - It shows a Facts pair, "Before" and "After", with level names in words ("Can follow" to "Can do with help"). The tutor's caption gives the reason.
  - `raised`: agree ring icon.
  - `lowered`: neutral ink. Never vermillion, because being lowered isn't failure.
  - `refused`: the learner asked to skip ahead. It says "Not yet" plus one sentence of why, and offers "Try the check" as the path forward.
  - "Undo" sits in the notice for 10 s on a learner-initiated change.
- **FinalCheck** is the one place a full step is justified.
  - Its header is "Final check" plus "4 questions, no hints" in words.
  - It uses the same Stage, Caption and AnswerBar, but with no SteerMenu.
  - It ends on a calm results view: serif heading, a Facts list (skill, level now, next review), and one ink "Done".
  - There are no confetti, XP or hearts.

**Examples**
- [Elevate: Current and Next Up difficulty](https://mobbin.com/screens/810ec22b-6493-466a-83c4-4958bf46d4c9) `id: 810ec22b-6493-466a-83c4-4958bf46d4c9 screens`
- [Duolingo: skipping a level (gated test)](https://mobbin.com/flows/fd7ad1ff-360d-4a77-8dee-85506f443b5c) `id: fd7ad1ff-360d-4a77-8dee-85506f443b5c flows`
- [Brilliant: completing a lesson](https://mobbin.com/flows/7335ef96-3c0d-4229-b002-ad7d17ae2204) `id: 7335ef96-3c0d-4229-b002-ad7d17ae2204 flows`

**Tension:** Elevate shows "69/400" and Speak shows "QUESTION 1/9" in tracked caps. Both break Decision 14 and the eyebrow ban. Elevate's two-labelled-numbers block is exactly our Facts pattern, so keep that and drop the rest.

---

## Design system changes suggested
1. **Add a "reveal" motion token.** Word fade-in at 120 ms, run at the 250 wpm cadence, with layout reserved up front so lines never reflow. Instant under reduced motion and on click.
2. **Split "wrong" into two states.** A first miss uses attention (yellow, "look again"). Conflict (vermillion strike) is only for a claim that contradicts the stage. Brilliant web's yellow "Incorrect." supports this.
3. **Add a dim level for Stage focus.** Non-focused nodes at 35%, edges to hairline grey (WRITER pattern). Add an `earlier` text tone at ink 55%.
4. **Add a Band primitive.** A full-width notice slot under the SessionBar for LeaseNotice, ReplayBanner and TutorWaiting `lost`. Modals are banned for session state.
5. **Selection chip as a named part.** Every pressable stage node mirrors into `AnswerBar.Selection` (Strut, Claude design).
6. **Make the send slot reserved but empty** when there's no text, so the bar "only waits" without the layout jumping.
7. **Never dash tutor-provided content.** Dashed stays the "own" signal; Quizlet uses dashed for correct answers.

## Top 10 examples to save
1. `a570bb0f-c127-4ecf-8fb9-d66668b353c7` screens: Brilliant web, single ink Check shell
2. `333e9f8a-ac0b-47d3-8887-82f6f13e71db` screens: Brilliant web, chart node pressed as answer
3. `ae2e9e8a-5f6c-4a8b-b024-ab31a12d898d` screens: Brilliant iOS, lesson canvas plus progress dots
4. `8602c3e3-6966-49be-8537-e6368f94fe50` screens: Brink, word-by-word caption
5. `25841e2c-ae18-4bdc-8ac7-c1707513118f` screens: Claude iOS, send appears with text
6. `1301bdca-619b-47d0-b3d3-821a20eab5b2` screens: Strut, selection becomes composer chip
7. `94b4bb69-45ad-4ca0-934b-a03e1e33a880` screens: Lovable, Back to latest replay bar
8. `810ec22b-6493-466a-83c4-4958bf46d4c9` screens: Elevate, Current and Next Up level change
9. `2460ef6c-5f63-45c8-8f73-8e95f3d904b7` screens: Perplexity, Thinking with elapsed time
10. `39cd0c63-a965-4b59-ad49-039a5968a19d` screens: WRITER, focused path, rest greyed
