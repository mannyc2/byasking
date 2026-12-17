# Reading, sources and stage-content components: Mobbin research

Scope: Passage, Reader, PassageNote, Citation, SourcesSheet, WhyPanel, Provenance, AgentMark, SourceList, AddSource, SavedBeats, ArgumentMap, Timeline, CodeWalk, DiagramScene. 21 searches, iOS and web.

## 1. Passage and PassageNote (selection as an answer)

**Pattern.** Every reader shows the same three layers: a selection (system blue fill with round handles), an edit menu that floats just above the selection, and stored highlights in a different form. Pocket shows a horizontal menu with Copy, Highlight, Translate, Share above a blue selection. Matter fills a whole paragraph with flat yellow and puts a dark pill menu above it (Note, Copy, Co-Reader, Remove in red). Fable is the most useful: the user's own highlights are a green underline, the live selection is a blue fill, and the menu reads Private Note, Share, Dictionary. So it uses two marks, one for "stored" and one for "selecting now". Headway lets you correct a selection in an "Adjust highlight" sheet with drag handles and one full-width Save button. On the web, Grammarly puts short labels in the left margin ("Offer discovery call tips"), joined by dots to the lines they refer to, and opens a popover card anchored under the sentence.

**Direction for us.**
- Passage parts: `Passage.Root`, `Passage.Ref` (Stephanus number in the left margin, UI small 14, grey, tabular figures), `Passage.Text` (serif reading 20/1.6), `Passage.Mark` (variant: `link1|link2|link3|attention|agree|conflict|own`), `Passage.SelectionMenu`.
- Tutor marks use link hues as a thin underline (2 px, offset 3 px), not a fill. That keeps fill free for `attention` (yellow highlighter) and leaves the text readable. Learner notes use `own` (dashed underline, ink).
- **Selection as an answer.** When the beat asks the learner to point at a phrase, the selection menu has one ink primary, "Answer with this", plus a quiet "Adjust" button. On phone, Adjust opens Headway's sheet with handles. On press, the selected phrase becomes an `own` mark and the caption continues. There is no confirmation dialog: undo is a 5 s "Undo" in the answer bar.
- PassageNote: a `Note` action on the menu opens a one-line field under the paragraph (inline on web, keyboard sheet on phone). The saved note shows as a small `own` marker in the margin beside the Ref. Pressing the marker opens the note.
- TUI: underline for link marks, reverse video for selection, `[n]` refs in a gutter.

**Examples.**
- [Fable: stored highlights underlined, live selection with menu](https://mobbin.com/screens/37c599ad-b4f0-469e-825e-6e2e972b6953) <!-- id: 37c599ad-b4f0-469e-825e-6e2e972b6953 screens -->
- [Matter: paragraph highlight with pill menu](https://mobbin.com/screens/ee97ab8f-d8de-4f53-8e01-d7f7180ede9f) <!-- id: ee97ab8f-d8de-4f53-8e01-d7f7180ede9f screens -->
- [Headway: Adjust highlight sheet with handles](https://mobbin.com/screens/7d16bea4-c2d4-4911-a977-694d1da6c2a8) <!-- id: 7d16bea4-c2d4-4911-a977-694d1da6c2a8 screens -->
- [Grammarly: margin labels with an anchored popover](https://mobbin.com/screens/70646122-40d6-459d-b7fd-0e60beec93e9) <!-- id: 70646122-40d6-459d-b7fd-0e60beec93e9 screens -->

**Tension.** Matter and Fable store highlights as yellow fill. Our yellow fill means "attention", a signal from the tutor. My pick: learner highlights are never filled. They use the `own` dashed underline, so fill stays a tutor signal.

## 2. Reader (contents, jump to a reference, margin, layout)

**Pattern.** Matter on the web: a centred serif column of about 36em, a thin icon rail on the left (listen, archive, Aa, more), and a collapsible "Notebook" panel on the right, about 230 px wide, holding a "Take a note…" field and the quoted highlights. Apple Books on iOS: a floating menu above the bottom edge (Contents with progress, Search Book, Themes & Settings, plus a row of round icon buttons), and the page count "1 of 622" in small grey text at the bottom. Its Contents is a large sheet: cover, title and current page at the top, then rows of "Chapter N" with the page number right-aligned in grey, and the current row on a grey fill. Search Book shows results as a bold chapter label with the page number on the right and a serif excerpt with the match in bold. Fable's notebook sheet uses a segmented control (Contents, Highlights, Notes, Tabs). Notion's side peek has three modes: Side peek, Center peek, Full page.

**Direction for us.**
- `Reader.Root` with `layout: "full" | "beside"`, the Notion peek model. "Beside" docks the reader at 420 to 480 px next to the stage on desktop. On phone, "beside" becomes a sheet at the medium detent that the learner can drag up to full.
- `Reader.Contents`: rows with the section title on the left and the Stephanus range on the right (two places, never "70a–71b · Meno"). The current section gets a grey fill, never a hue.
- `Reader.Jump`: one field that takes a reference ("82b") or words. Results are shaped like Apple Books search (ref label, serif excerpt, match in weight 600). On Enter, the reader scrolls to the ref and pulses an `attention` fill for 480 ms, then fades it.
- `Reader.Margin`: on web, a right column for notes, like Matter's Notebook but with no accent border. On phone, notes open as a sheet from a margin marker.
- Location: a Facts pair (Section, Page), never "Page 1 of 622".
- Empty: "No notes yet. Select a phrase to add one." Loading: grey serif line placeholders at the reading measure.

**Examples.**
- [Matter web: reader with Notebook side panel](https://mobbin.com/screens/0fc8ad13-047f-42ed-a2ad-64be71f81f6d) <!-- id: 0fc8ad13-047f-42ed-a2ad-64be71f81f6d screens -->
- [Apple Books: Contents sheet with page numbers](https://mobbin.com/screens/f4100da8-5edc-46ba-93bf-a68d2a541c02) <!-- id: f4100da8-5edc-46ba-93bf-a68d2a541c02 screens -->
- [Apple Books: Search Book results](https://mobbin.com/screens/df9458bb-93ae-4866-b225-8d4a0f9e23d4) <!-- id: df9458bb-93ae-4866-b225-8d4a0f9e23d4 screens -->
- [Notion: side, center and full page peek modes](https://mobbin.com/screens/8a6a33e6-ab41-4afb-9e51-dc4f108e39ee) <!-- id: 8a6a33e6-ab41-4afb-9e51-dc4f108e39ee screens -->

**Tension.** Matter's notebook marks each quoted highlight with a left yellow bar, which is a one-sided accent border and banned. Apple Books writes "Contents · 0%", a joined separator. Pick: show the quoted text in serif italic with its ref above it as a label, and show progress as its own value.

## 3. Citation and SourcesSheet

**Pattern.** On the web, Perplexity puts a grey pill at the end of a sentence ("tomsguide +1", small text) and a "3 sources" pill with stacked favicons under the paragraph. Hovering a pill opens a card with a pager ("1/2" with arrows), the domain, a bold title, the author and a 3-line excerpt. Pressing it opens a right panel headed "3 sources" with rows of favicon and domain, a bold title and a 2-line excerpt. ChatGPT on iOS uses a bottom sheet: a segmented control (Sources, Activity), a count, then rows grouped by domain, each with a small circled citation number, a bold title and an excerpt. On web, ChatGPT puts the same list in a right panel and shows inline domain chips. Elicit's source modal highlights the supporting quote inside the source text in teal and has a "2 of 2" pager and an "Open paper" button. That is evidence shown in place.

**Direction for us.**
- `Citation` variants: `inline` (a superscript-sized chip after the clause: the ref "Meno 82b" in UI small, on a grey 3 px-radius fill) and `chip` (in lists: short title plus ref). States: default, hover or focus (peek), `unshared` (a dashed outline in grey with a lock glyph and the words "Not shared", so the learner can see a source exists but can't open it).
- `Citation.Peek`: on desktop it opens after 200 ms of hover or on focus. On phone it opens on tap as a small popover. Contents: the source title, a ref Facts pair (Source, Passage), and a serif excerpt with the cited phrase in `attention` fill, the Elicit idea. One action, "Open in reader", jumps to the Reader at that ref.
- `SourcesSheet`: a side sheet on desktop (400 px, ground surface, one hairline border on the left), a bottom sheet on phone (medium and large detents). Rows: title, a Facts line (Edition, Translator), and the cited refs as chips. No favicons: classical sources don't have them. Use a typographic initial instead.
- TUI: inline `[1]`, with the list printed under the caption when requested.

**Examples.**
- [Perplexity: citation hover card with pager](https://mobbin.com/screens/9bd45c42-abfc-4488-b961-0acfa0a60c0a) <!-- id: 9bd45c42-abfc-4488-b961-0acfa0a60c0a screens -->
- [Perplexity: sources side panel](https://mobbin.com/screens/fa28b1b4-e249-46f0-a225-087a1c36e00b) <!-- id: fa28b1b4-e249-46f0-a225-087a1c36e00b screens -->
- [ChatGPT iOS: Sources bottom sheet grouped by source](https://mobbin.com/screens/57a5fc2b-4f37-4b1b-9006-579e4a3df0c7) <!-- id: 57a5fc2b-4f37-4b1b-9006-579e4a3df0c7 screens -->
- [Elicit: supporting quote highlighted inside the source](https://mobbin.com/screens/a2a5458d-f13d-4700-a0f9-a6be54ba47bd) <!-- id: a2a5458d-f13d-4700-a0f9-a6be54ba47bd screens -->

**Tension.** Perplexity's "tomsguide +1" chip is grey, small, and set in a near-mono face. Our rule bans mono for anything but code. Pick: Atkinson small 14 on a grey fill.

## 4. WhyPanel, Provenance, AgentMark

**Pattern.** Rox opens a modal: a claim paragraph, a "Recommended action" heading, a collapsed "Reasoning" disclosure in grey, a "1 source" chip, and a small note that AI can make mistakes. Microsoft Copilot has a "See my thinking" button that opens a right panel listing its steps, each with a dot and a bold verb ("Searching …"), with a numbered References list in the main column. Dropbox Dash puts a grey disclosure, "Analyzing 20 sources from Gmail >", above the answer. TheyDo's side panel has an Evidence tab with an empty state ("Evidence helps provide context…", "Link evidence") and the line "Created 4 minutes ago by You". Fabric's Info panel is the cleanest Facts list: a grey label (Created, Modified, Author, AI Summary) with the value under it. In activity feeds, ClickUp marks automated changes with the bot's name ("ClickBot (Automation #3…)") and incident.io puts the time in a left gutter with the event in bold.

**Direction for us.**
- `WhyPanel` parts: `Claim` (serif 20, one sentence), `Evidence` (a list of Passage excerpts with link-hue marks that match the caption), `Sources` (Citation chips), and `Provenance` at the foot. Variants: `popover` (desktop, from a "Why?" text button beside the caption), `sheet` (phone), `inline` (TUI and reduced layouts). Reasoning stays collapsed behind a "How the tutor got here" disclosure, as Rox does.
- No "AI can make mistakes" boilerplate. Correcting a grade is the real way out: a quiet "This grade is wrong" button in the panel opens the correction flow.
- `Provenance`: a Facts list (Made by, Made on, Model, From source), never "Claude · 3 Dec". Relative time in words ("4 minutes ago"), with the exact time in a tooltip.
- `AgentMark`: a small ink outline badge (3 px radius, label 15/500) that reads "Claude Code" or "claude.ai", with the product's glyph and no colour. It sits in the Provenance row and on stage nodes an agent added. It is never a coloured pill.

**Examples.**
- [Rox: insight modal with collapsed Reasoning and source chip](https://mobbin.com/screens/3f692f59-31ca-4254-8d47-1112661613a1) <!-- id: 3f692f59-31ca-4254-8d47-1112661613a1 screens -->
- [Microsoft Copilot: See my thinking panel and references](https://mobbin.com/screens/e631b279-cfc4-4c1c-85c9-f06c838b8df2) <!-- id: e631b279-cfc4-4c1c-85c9-f06c838b8df2 screens -->
- [Fabric: Info panel as a label and value list](https://mobbin.com/screens/9402dc4d-f4c9-482f-9d08-339f74d3d877) <!-- id: 9402dc4d-f4c9-482f-9d08-339f74d3d877 screens -->
- [ClickUp: activity feed that names the automation](https://mobbin.com/screens/3a6160ae-bbc4-4ade-8914-228e7e89f839) <!-- id: 3a6160ae-bbc4-4ade-8914-228e7e89f839 screens -->

**Tension.** Tripadvisor's AI planner highlights phrases in its answer in green, each tied to a card on the right. That is our link-hue idea, and it validates it, but it uses one colour for every link. We keep up to three distinct hues so each phrase can be matched to its part.

## 5. SourceList and AddSource

**Pattern.** NotebookLM (Gemini Notebook) on the web has three columns: Sources, Chat, Studio. With no sources, the Sources column shows a centred icon and "Saved sources will appear here". Its URL dialog has a large paste field, a bullet list of limits, and a disabled Insert button until something is pasted. Gemini offers four tiles: Upload files, Add from Drive, Add websites, Copied text. Intercom's upload flow shows a drop zone, then a toast ("can take a few minutes"), then an amber banner while content is ingested; each row in its table has a status of a green dot with "Live" or a yellow dot with "Syncing…". StackAI shows a spinner that turns into a green check per file, with a footer of Files, Indexed and Errors as separate values. Zapier shows "Loading info…" with a Cancel button, then a toast, "Processed knowledge sources". On iOS, ChatGPT and NotebookLM show add options in a bottom sheet list (photos, files, text, Drive, Slack with "Connect"). Blinkist's "Paste a link" sheet has a field, a Paste button and a disabled main action. Whoop shows "Analyzing your upload…" as a card that explains the wait and promises a notification.

**Direction for us.**
- `SourceList.Row`: title in serif 20, then a Facts block (Edition, Translator, Licence), then a status. Status forms: `ingesting` (an inline step list with the current step in ink and the rest grey), `ready` (no badge, since ready is the normal state), `failed` (the vermillion conflict form: a strike through the status word, the reason in words, and a "Try again" button), `not shared` (dashed grey with "Not shared"). Never a coloured dot alone.
- `AddSource`: one field that takes a search, a URL or a dropped file. The tutor answers with a guess on one line: "I'll add the Perseus Greek text with Lamb's translation." The ink primary is "Add it" and the quiet button is "Choose another". After adding, the row joins the list straight away in the `ingesting` state with named steps (Fetching, Splitting into passages, Numbering references, Ready). There is no full-screen wait.
- Errors stay in the row. Undo: "Remove" on a row that has just been added. Phone: a bottom sheet with the same field at the top and recent and suggested sources below.

**Examples.**
- [Gemini Notebook: add website URLs dialog and empty sources](https://mobbin.com/screens/7b363f63-caa2-4688-93ed-d72e19d9ae30) <!-- id: 7b363f63-caa2-4688-93ed-d72e19d9ae30 screens -->
- [Intercom: upload document flow with ingest banner and statuses](https://mobbin.com/flows/18712de1-2440-4803-8219-60967dae5874) <!-- id: 18712de1-2440-4803-8219-60967dae5874 flows -->
- [StackAI: per-file index status, spinner to check](https://mobbin.com/flows/0fc54d36-bd44-44af-b4cb-f960d7c5f03f) <!-- id: 0fc54d36-bd44-44af-b4cb-f960d7c5f03f flows -->
- [Google NotebookLM iOS: add source bottom sheet](https://mobbin.com/screens/7eed5bde-49ce-47c2-8a9a-ad778083995e) <!-- id: 7eed5bde-49ce-47c2-8a9a-ad778083995e screens -->

**Tension.** These products show green dots for Live and yellow dots for Syncing. Our yellow means attention. Pick: ingesting is shown as words and steps; only `failed` uses a signal colour.

## 6. SavedBeats

**Pattern.** On the web, Gamma has a grid of cards (a 16:10 thumbnail, a title, a small "Private" chip, the creator and time), filter pills (All, Recently viewed, Created by you, Favorites) and a Grid and List toggle at the top right. NotebookLM's featured notebooks are photo cards with the source count joined to the date. On iOS, Etsy and Afterpay use 2-column grids with a heart in the corner of each image.

**Direction for us.** Each beat preview is the stage drawn small: the scene itself on a white stage, not a photo, with the caption's first line in serif below and Facts (Skill, Saved) under that. Pin is an icon toggle in the corner, shown on hover on web and always on phone. Pinned beats form their own row at the top. No card border: separate the tiles with 24 px gaps on the grey ground, since the tiles are already white. The List variant is one row per beat (title, skill, date in separate columns). Empty: "Beats you save from the stage appear here."

**Examples.**
- [Gamma: library grid with grid and list toggle and filters](https://mobbin.com/screens/71a52076-1437-4379-8264-300946eabe22) <!-- id: 71a52076-1437-4379-8264-300946eabe22 screens -->
- [Etsy iOS: 2-column saved grid with toggle](https://mobbin.com/screens/6cc23b9f-c239-4890-898a-1cf44105bcac) <!-- id: 6cc23b9f-c239-4890-898a-1cf44105bcac screens -->

**Tension.** An identical card grid is on the banned list. Pick: it's acceptable here because each tile shows different content (a different scene kind), but use no border and no shadow, and let the pinned row break the rhythm.

## 7. ArgumentMap and DiagramScene

**Pattern.** Imprint, a learning app, is the closest match on iOS. A caption bubble at the top reads "I'll make connections…", with a small node graph below it: filled circles with rings for active nodes, dotted edges, labels in small type beside the nodes, and grey for inactive nodes. Typeform's logic view on the web shows white rounded cards with curved ink edges that converge into one end node. That is exactly the premises-into-conclusion shape. Figma's mind map uses labels with no boxes and curved grey edges. WRITER puts a minimap with zoom controls (−, 66%, +) in the bottom-left. ClickUp gives each branch its own colour. That is decorative, and we avoid it.

**Direction for us.**
- Parts: `Map.Canvas`, `Map.Node` (variants `premise|conclusion|objection|own`, states agree, conflict, attention, own), `Map.Edge` (`supports|attacks`; attack edges use a vermillion strike mark at their midpoint), `Map.Converge` (the join where premises meet before the conclusion). Lay the map out top to bottom, conclusion last, auto-placed, with no free dragging by default.
- Nodes: white, 6 px radius, hairline border, label 15/500 or serif 20 for quoted premises. Edges: 1.5 px ink-grey with curves, and an arrowhead only on the conclusion. The edge a caption names takes that link hue.
- Press a node to answer. It gets a solid ring for 200 ms, then the tutor's verdict state. An own node enters with a dashed border, fading and moving 8 px.
- Phone: the map fits the stage width. If it's wider, the learner pans and pinches, and a "Fit" button appears in the corner. No minimap on phone. TUI: an indented outline with `├─ supports` and `└─ attacks`.
- DiagramScene shares `Map.Canvas` and `Map.Edge` and adds free-positioned shapes and labelled regions.

**Examples.**
- [Imprint iOS: learning graph with caption and dotted edges](https://mobbin.com/screens/2e880805-5294-4777-a1bd-87a434706cf1) <!-- id: 2e880805-5294-4777-a1bd-87a434706cf1 screens -->
- [Typeform: logic map with branches converging on one node](https://mobbin.com/screens/be7202db-31d0-48ee-8103-40dec781608d) <!-- id: be7202db-31d0-48ee-8103-40dec781608d screens -->
- [Figma: mind map with boxless labels and curved edges](https://mobbin.com/screens/8713f933-59a3-424f-b2a6-9347299667c5) <!-- id: 8713f933-59a3-424f-b2a6-9347299667c5 screens -->
- [WRITER: node canvas with minimap and zoom](https://mobbin.com/screens/39cd0c63-a965-4b59-ad49-039a5968a19d) <!-- id: 39cd0c63-a965-4b59-ad49-039a5968a19d screens -->

**Tension.** Imprint gives each cluster its own colour (purple, green). Pick: no. Colour appears only where the caption points.

## 8. Timeline

**Pattern.** On iOS, all the strong examples are vertical. In Shop's delivery progress, small dots sit on a thin line, a grey line of place and time sits above a bold event title, and the end points get bigger icons. Oura puts icon nodes on a line, the time as a label and a card for each detail. Afterpay shows the current item as a hollow ring and future items as grey dots, with the date in bold and the status under it. On the web, timelines are horizontal: Basecamp shows "Today" as an ink pill on a vertical line across week columns; Miro shows bars plus diamond milestones with dashed drop lines; Notion marks today with a red line.

**Direction for us.** `Timeline` with `orientation: vertical` on phone and in TUI, and `horizontal` on desktop when the span fits. Parts: `Axis` (era labels, small 14, grey), `Event` (a dot, a date label above, a serif title, an optional excerpt), `Span` (a bar for a period), `Marker` (the event a caption points to, in a link hue). Dates are their own value, never "399 BC · Athens". Press an event to answer or to open its passage. Gaps of uncertain date use a dashed axis segment.

**Examples.**
- [Shop: vertical progress timeline in a sheet](https://mobbin.com/screens/9fede023-cfcc-4a67-a3c4-693f668f0ccf) <!-- id: 9fede023-cfcc-4a67-a3c4-693f668f0ccf screens -->
- [Afterpay: current item as a hollow node, future items grey](https://mobbin.com/screens/3143a387-24d6-42b2-b0b4-94f2589cea72) <!-- id: 3143a387-24d6-42b2-b0b4-94f2589cea72 screens -->
- [Miro: horizontal timeline with milestones and today marker](https://mobbin.com/screens/0e0bae61-13e4-40e6-a0f3-7d9b37bc06b8) <!-- id: 0e0bae61-13e4-40e6-a0f3-7d9b37bc06b8 screens -->

**Tension.** None major. Avoid Oura's cards on every event: that would be cards everywhere.

## 9. CodeWalk

**Pattern.** GitHub iOS: grey line numbers, and the focused line on a full-width yellow fill. Cursor iOS is the best phone pattern: code excerpts sit inside the prose as small blocks headed "JS CalendarGrid.js Ln 39–43", with the explanation between them. That is a code walk. Mimo, a learning app, puts the prompt above an editor with tabs (index.html, Browser), a hint ("Tap the code to enter the solution") and a floating check button. GitLab places a comment thread inline under line 10 of a diff, with a reply field. v0 folds unchanged code into a row ("6 hidden lines").

**Direction for us.** Parts: `Code.Root`, `Code.Gutter`, `Code.Line` (states focus, which is the attention fill, and link1–3 for the line a caption names), `Code.Fold` ("12 lines hidden", press to show), `Code.Note` (a margin note on desktop; inline under the line on phone, like GitLab), `Code.Editable` (only the marked region can be edited; the rest is read-only grey). Atkinson Hyperlegible Mono at 15, light surface. The walk advances with the caption: the focus moves line by line with a 200 ms fill crossfade. The phone uses Cursor's excerpt blocks, with the file and lines as a label row and the lines as separate values ("Lines 39 to 43").

**Examples.**
- [Cursor iOS: code excerpts with file and line labels inside prose](https://mobbin.com/screens/ca182c85-0169-45a6-a3e3-a01f1bb01d54) <!-- id: ca182c85-0169-45a6-a3e3-a01f1bb01d54 screens -->
- [GitHub iOS: focused line highlight](https://mobbin.com/screens/461f9888-304f-4e3f-b0f6-cf1f200dff51) <!-- id: 461f9888-304f-4e3f-b0f6-cf1f200dff51 screens -->
- [GitLab: inline comment thread under a code line](https://mobbin.com/screens/5dc51455-c50f-403e-a5bf-ca8e432784b4) <!-- id: 5dc51455-c50f-403e-a5bf-ca8e432784b4 screens -->
- [Mimo: lesson prompt above an editable code task](https://mobbin.com/screens/b8ce1ef7-9fbe-43af-a49b-f2348c587ebb) <!-- id: b8ce1ef7-9fbe-43af-a49b-f2348c587ebb screens -->

**Tension.** Syntax colouring brings a lot of hue into a view where colour is meant only for signals. Pick: monochrome code (ink, with grey for comments and weight for keywords), so link hues and the focus fill stand out. Offer a colour theme as an option.

## Design system changes suggested
1. Add a rule: **learner marks are never filled.** Fill is reserved for tutor attention; learner highlights and notes use the `own` dashed underline.
2. Add a **Peek** primitive (hover-intent popover on desktop, a popover or sheet on phone) shared by Citation, Margin notes and the Why button.
3. Add **Sheet** with detents (medium and large) and **SidePanel** (400 to 480 px). The Reader "beside" layout, SourcesSheet and WhyPanel all compose them.
4. Add an **unshared** form: a dashed grey outline with a lock glyph and the words "Not shared". It is not a signal colour.
5. Add a **StepList** primitive (current step in ink, others grey, failed step struck in vermillion) for ingest, and to reuse for the agent's work.
6. Code is **monochrome by default**, using weight not hue.
7. Status dots alone are not allowed: status is words, with a form only for agree and conflict.
8. AgentMark is an ink outline badge with no colour.

## Top 10 examples to save
1. 37c599ad-b4f0-469e-825e-6e2e972b6953 screens (Fable selection with stored highlights)
2. 0fc8ad13-047f-42ed-a2ad-64be71f81f6d screens (Matter reader with Notebook panel)
3. f4100da8-5edc-46ba-93bf-a68d2a541c02 screens (Apple Books contents)
4. 9bd45c42-abfc-4488-b961-0acfa0a60c0a screens (Perplexity citation hover)
5. 57a5fc2b-4f37-4b1b-9006-579e4a3df0c7 screens (ChatGPT sources sheet)
6. a2a5458d-f13d-4700-a0f9-a6be54ba47bd screens (Elicit quote in source)
7. 18712de1-2440-4803-8219-60967dae5874 flows (Intercom ingest)
8. 2e880805-5294-4777-a1bd-87a434706cf1 screens (Imprint learning graph)
9. be7202db-31d0-48ee-8103-40dec781608d screens (Typeform converging map)
10. ca182c85-0169-45a6-a3e3-a01f1bb01d54 screens (Cursor code walk excerpts)
