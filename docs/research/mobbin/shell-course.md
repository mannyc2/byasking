# App shell, course and shared components: Mobbin research

Scope: AppShell, Nav, AccountMenu, LiveStatus, PageHeader, Section; StartCourse, ConnectAgent; CourseHeader, CourseCard, CourseBrowser, ShareCourse, VersionNotice, ReportCourse; FilterBar, DataList, EmptyState, ErrorState, Notice, ConfirmDialog, StepUpPrompt, ItemMenu, StatedGuess, KeyHints, CommandLine, ShareToCourse. 23 searches across iOS and web.

---

## 1. AppShell, Nav, AccountMenu, LiveStatus

**Pattern**
- Linear web: a 220 px sidebar on a slightly darker grey than the content. The content sits in an inset panel with a 1 px hairline and about 8 px radius. Rows are 28 px tall, with a 14 px icon and a 13–14 px label. The count ("Inbox 4") is right-aligned in muted grey in its own column, not in a badge. Group headers ("Workspace ▾", "Your teams") are sentence case and muted, with no uppercase. Search and new-item icons sit beside the workspace switcher at the top. "What's new" is a small card pinned at the bottom.
- ChatGPT and v0: the account row sits at the sidebar foot, with the avatar, the name and the plan on a second line. A plan or upgrade button sits to its right.
- Brilliant iOS: three tabs (Home, Courses, You). The bar is a floating rounded bar with the icon above the label, and the selected tab gets a grey pill behind it. The same floating bar shows up in Klarna, Quo, Matter and Polarsteps (iOS 26 system style).
- LiveStatus: Meetup shows "Disconnected" as a small tinted pill with an icon, with a "Reconnect" button beside it. Monarch shows connecting as two marks joined by animated dots, with a checklist ("Syncing accounts ✓", "Syncing transactions") underneath.

**Direction for us**
- `AppShell` parts: `Sidebar`, `Main`, `TabBar`, `SessionFrame`. On web the Sidebar is 240 px on the ground grey and Main is a lighter inset surface with a 1 px rule and a 6 px radius. On phone, use the native SwiftUI `TabView` and take whatever the system draws; don't imitate the glass bar on web. The `session` variant removes Sidebar and TabBar entirely and leaves only a quiet top-left Exit control and LiveStatus.
- `Nav` has the variants `vertical | horizontal | tabbar`. `NavItem` takes `icon`, `label` and `count`. The due count sits in its own right column in UI small (14) with tabular numerals and ink at 60%. It turns full ink only when the count is above 0 and the item is "Review", and never red. On the tab bar, use the system badge tinted ink, not red.
- `AccountMenu`: the trigger is the sidebar footer row with the avatar and name. The menu is a popover on web and a sheet on phone. Its groups are Account (Settings, Connected agents), Appearance (Theme: Light, Dark, System), and Sign out last in plain ink. Use rows with title and description only where a choice needs explaining (as Hootsuite does).
- `LiveStatus` states: `connecting` shows a dot with a slow 480 ms pulse and the word "Connecting". `live` shows a solid dot and the word "Live", and hides itself after 3 s on the session screen. `offline` shows "Offline" in ink plus a "Retry" text button. Every state has a word, so it never relies on colour alone. Pulsing stops under reduced motion.
- TUI: the sidebar becomes a one-line top bar of the nav keys, and LiveStatus becomes a right-aligned word.

**Examples**
- [Linear: sidebar with right-aligned counts and undo toast](https://mobbin.com/screens/96025326-bf5d-4fa6-a85d-72f002abffe0) <!-- id: 96025326-bf5d-4fa6-a85d-72f002abffe0 screens -->
- [Brilliant: three-tab floating bar, single Start primary](https://mobbin.com/screens/8ad69ea6-81ed-4197-863d-ccba9f524a8f) <!-- id: 8ad69ea6-81ed-4197-863d-ccba9f524a8f screens -->
- [ChatGPT: sidebar footer account row, centred first prompt](https://mobbin.com/screens/44ae986b-cc6f-412f-a5db-bd13f0842f9c) <!-- id: 44ae986b-cc6f-412f-a5db-bd13f0842f9c screens -->
- [Meetup: Disconnected pill with Reconnect](https://mobbin.com/screens/9a6077fe-c60a-4d32-8ce4-743766568e57) <!-- id: 9a6077fe-c60a-4d32-8ce4-743766568e57 screens -->

**Tension**: Linear uses violet for the selected team. We keep selection as an ink-tinted row (ink at 6%). Brilliant's pill tab bar uses a shadow and a glow-like lift. We let iOS draw its own bar and keep the web phone layout flat, with a 1 px top rule.

## 2. PageHeader, Section

**Pattern**: Notion puts a 32–40 px bold title flush left at the top of the content, with tabs or filter chips under it and the primary action ("New page") on the right of the title row. Linear uses a 40 px top bar with a breadcrumb ("Views > High Priority") and icon actions on the right. Coursera and Render add eyebrows ("BLUEPRINT"), which we ban.

**Direction**: `PageHeader` parts are `Back`, `Title` (serif title 34 on web, 28 on phone), `Description` (UI body, measure 36em), `Actions` (at most one ink primary, the others quiet) and `Toolbar` (a slot for FilterBar or tabs). Back is a text link with a chevron ("Courses"), never a breadcrumb chain joined by "/". On phone, Title becomes the large title and collapses into the nav bar on scroll. `Section` is an h2 in serif heading 26 (20 on phone) with an optional `Description` and a trailing `Action` link. Sections are separated by 48 px of space, not by cards.

**Examples**
- [Notion: library title, tabs, empty table](https://mobbin.com/screens/efba4a5c-d108-4388-9210-12a819599453) <!-- id: efba4a5c-d108-4388-9210-12a819599453 screens -->
- [Linear: view header with Save and Cancel, filter chip row](https://mobbin.com/screens/b230cf2f-37bf-4621-8aab-e50003d63813) <!-- id: b230cf2f-37bf-4621-8aab-e50003d63813 screens -->

**Tension**: none major. Our serif titles are an outlier among tools, but Manus and Claude Code's connect page both use a serif display line in UI, and it reads well.

## 3. StartCourse (first run)

**Pattern**
- Brilliant iOS onboarding: a segmented progress bar at the top and one question per screen. The level choice is a 2x2 grid of cards, each showing a real code sample (`print("hello")`, `for i in range(5):`), a name and a one-line self-description. A full-width ink "Continue" pill sits pinned above the home indicator and stays disabled until something is chosen. Nibble asks around 10 questions and uses emoji.
- ChatGPT, v0 and Manus web: one centred line ("What do you want to create?", serif on Manus) over a single input, with suggestion chips under it on some.

**Direction**
- One screen. The serif title is "What do you want to learn?", followed by a multi-line input (reading 20, serif, because it is the learner's own words) and a quiet "Or start from a text" link. There are no chips, because they put words in the learner's mouth.
- On submit, the input stays in view and the tutor answers with a caption-style sentence revealed at 250 wpm: "I'll start with Plato's Meno and assume you can follow an argument but haven't met the text." That stated guess is a `StatedGuess` (section 12), with Change links on "Meno" and "can follow".
- One ink "Start" button. The secondary action is "Change my answer" as a text link. Loading means the caption area shows three quiet dots, never a skeleton. If an error occurs, the input keeps its text and an inline Notice reads "Couldn't reach the tutor. Try again".
- Borrow Brilliant's idea of showing the level as an example of the skill ("you can follow this: ...") rather than as a label, but only as a Change choice, not as a required step.

**Examples**
- [Brilliant: onboarding with level cards that show real code](https://mobbin.com/flows/7ffbd4f0-78d1-49be-bf0d-9c90cac00e8c) <!-- id: 7ffbd4f0-78d1-49be-bf0d-9c90cac00e8c flows -->
- [v0: single "What do you want to create?" prompt](https://mobbin.com/screens/137638b7-d526-46b4-8cd1-d6743a4d7589) <!-- id: 137638b7-d526-46b4-8cd1-d6743a4d7589 screens -->
- [Manus: serif question over one input](https://mobbin.com/screens/957e5b49-2519-43dc-aa02-a8cc43899e59) <!-- id: 957e5b49-2519-43dc-aa02-a8cc43899e59 screens -->

**Tension**: the strong learning apps profile people over 10 to 20 screens. We pick one question plus a stated guess. It is faster and more honest, and it is the product's thesis.

## 4. ConnectAgent

**Pattern**
- Claude Code "Connect your terminal": a centred serif title, a one-line subtitle, a terminal mock showing `/web-setup`, the sentence "Open Claude Code and run `/web-setup` to connect", and a "Connect a different way" link.
- Supabase: a segmented choice across the top (Framework, Direct, ORM, MCP), each segment with a sub-label. Then a client dropdown ("Claude Code"), then numbered steps, each with a mono command block and a copy icon.
- Graphite: a numbered checklist. Completed steps are struck through with a check, the current step is expanded with its command, and future steps are dimmed. "We'll detect and move you to the next step automatically."
- Braintrust: a "Waiting for logs" pill with a spinner at the top centre while the user runs the command.

**Direction**
- `ConnectAgent` parts: `Choice` (a radio card row on desktop and a stacked list on phone, with three options: Claude Code, claude.ai, Hosted, each with a one-line consequence), `Steps` (an ordered list; each `Step` has a title and an optional `Command`) and `Status`.
- `Command`: mono on a light inset surface (ground minus 3%), with a 6 px radius and a "Copy" text button on the right. After a press it reads "Copied" for 2 s and is announced to screen readers. No dark terminal.
- `Status` moves through `waiting`, `connected` and `failed`. Waiting shows "Waiting for Claude Code…" with a pulsing dot beside the current step, as in Graphite: detect, then advance. Connected swaps the steps for a Facts list (Agent: Claude Code; Connected: just now; Can: read courses, add sources) and one ink "Done". Failed keeps the steps, shows an ErrorState inline and offers "Try again" and "Connect a different way".
- The phone shows claude.ai and Hosted first, because a terminal command is useless there. Claude Code shows as "Do this on your computer" with a send-link action.

**Examples**
- [Claude: connect your terminal with one command](https://mobbin.com/screens/4e6c7cbe-e04b-4e38-a342-5f63ed88eec2) <!-- id: 4e6c7cbe-e04b-4e38-a342-5f63ed88eec2 screens -->
- [Graphite: numbered steps that auto-advance, copy blocks](https://mobbin.com/screens/d5e25ee0-a30a-4bbe-bc78-e2fb213e811d) <!-- id: d5e25ee0-a30a-4bbe-bc78-e2fb213e811d screens -->
- [Supabase: choose MCP client, then numbered commands](https://mobbin.com/screens/901de620-3258-48e6-8692-6a0d1b13bb33) <!-- id: 901de620-3258-48e6-8692-6a0d1b13bb33 screens -->
- [Braintrust: "Waiting for logs" while you run a command](https://mobbin.com/screens/ba83882c-8314-4ec1-9b23-213e3314c7cd) <!-- id: ba83882c-8314-4ec1-9b23-213e3314c7cd screens -->

**Tension**: Claude's black terminal mock is striking, but it breaks "light surfaces" and pure black. We pick a light mono block. Graphite strikes through finished steps; our strike means conflict, so finished steps get a check and muted text instead.

## 5. CourseHeader, CourseCard, CourseBrowser

**Pattern**: Coursera web has a 220 px filter column on the left (checkbox groups with counts and "Show 6 more"), "Results for 'ux'", a removable active-filter chip with "Clear all", "Sort by: Best Match" on the right, and a three-column grid of image cards. Meta lines read "Beginner · Course · 1–4 Weeks" and "4.7 · 7.9K reviews". The newer Coursera uses a chip row of dropdown filters plus a "Filter & Sort (2)" button that opens a right side sheet with accordions, a "View (96)" primary and "Clear all". Brilliant's course list on iOS is a vertical stack of cards, each with an illustration, a title and a thin progress line.

**Direction**
- `CourseCard` has the variants `row | tile`. Row is the default: the serif subheading title, a one-line description, and a Facts group (Source: Plato, Meno; Skills: 12; Owner: Ada). Tile is only for a "Continue" shelf of at most three courses. No cover images unless the source has a real one (a manuscript page); never stock art. Progress shows as words ("6 of 12 skills you can do"), not a bar under every card.
- `CourseHeader` parts: `Title` (serif title), `Source` (an italic serif citation), `Facts` (Owner, Visibility, Version, Updated, each in its own place) and `Actions` (one ink "Start" or "Continue", with Share and ··· as quiet buttons).
- `CourseBrowser`: a search field on top that searches as you type with a 200 ms debounce, then FilterBar, then a DataList of rows. The results heading says it in words: "14 public courses match 'virtue'". Empty: "No public course on 'virtue' yet. You can start one", which opens StartCourse prefilled. Loading shows three row-shaped placeholders at ink 4%, with no shimmer.

**Examples**
- [Coursera: filter column, active chip, Clear all, sort](https://mobbin.com/screens/69ce3b55-5d49-4115-a760-805d564b1db4) <!-- id: 69ce3b55-5d49-4115-a760-805d564b1db4 screens -->
- [Coursera: Filter & Sort side sheet, View (96)](https://mobbin.com/screens/9f3ecc44-92be-494d-b377-5d53cbae39d7) <!-- id: 9f3ecc44-92be-494d-b377-5d53cbae39d7 screens -->
- [Brilliant: course list on iOS](https://mobbin.com/screens/8137c15c-de9a-45b4-be9b-d0528a67bf9f) <!-- id: 8137c15c-de9a-45b4-be9b-d0528a67bf9f screens -->

**Tension**: every catalogue uses identical image-card grids and "·"-joined meta. Both are banned for us (decision 14, identical card grids). We pick rows with Facts. That is denser and closer to Linear's lists.

## 6. FilterBar

**Pattern**: Linear shows a filter as a chip "Priority is High ×" with a "+" to add more, and shows "1 issue hidden by filters · Clear Filters" at the foot of the list. Phone sheets (Airbnb, Insight Timer, ElevenReader) use section headings, wrapping chips with the selected chip filled ink, and a footer with a "Clear all" text button on the left and an ink primary that carries the result count on the right ("Show 137 places", "Show 169 results"). Insight Timer sets the sheet headings in serif.

**Direction**: `FilterBar` parts are `Search`, `Filter` (one per facet), `Active` (removable chips) and `Clear`. On desktop it is one row: facets are dropdown buttons that open popovers with checkable rows and counts. On phone it is a single "Filters" button labelled with the active count ("Filters, 2 on") that opens a sheet with sections and chips. The footer holds "Clear all" and an ink "Show 14 courses" whose count updates live. When filters hide things, the list foot says so ("3 courses hidden by filters. Clear filters").

**Examples**
- [Airbnb: chip sheet with Clear all and "Show 137 places"](https://mobbin.com/screens/730866d9-5638-404f-a006-4864ec88951c) <!-- id: 730866d9-5638-404f-a006-4864ec88951c screens -->
- [Insight Timer: serif headings, ink selected chips, count CTA](https://mobbin.com/screens/f532c0e9-58ed-44c0-9d6e-572b20aeba58) <!-- id: f532c0e9-58ed-44c0-9d6e-572b20aeba58 screens -->
- [Linear: "1 issue hidden by filters, Clear Filters"](https://mobbin.com/screens/212fda35-366e-4dc0-a1d1-3b679659d6ab) <!-- id: 212fda35-366e-4dc0-a1d1-3b679659d6ab screens -->

**Tension**: every app uses full pill chips. We pick a 6 px radius, which still reads as a chip at 32 px height.

## 7. ShareCourse

**Pattern**
- v0 iOS: a sheet with a Share/Publish segmented control, then three stacked options (Private, Unlisted, Public). Each option has an icon, a title and a one-line consequence ("People with this link can view this chat"), and the selected option fills ink. At the bottom are two buttons, "Copied" (grey) and "Share" (ink).
- Notion web: a popover with Share and Publish tabs, a "General access" row with a dropdown, and a footer with "Learn about sharing" on the left and "Copy link" on the right.
- Nike: privacy options with paragraph explanations and radios.
- ClickUp: the public link shown in a read-only field with "Preview", settings toggles, and a pale red "Unpublish" at the bottom.

**Direction**
- Parts: `Visibility` (a radio group of three cards: Private "Only you", Link only "Anyone with the link can learn from it; it isn't listed", Public "Listed in Browse after review"), `Link` (a read-only field plus "Copy link", shown for Link only and Public), `Rights` (a checkbox: "I have the right to share these source texts", required for Public only), `Publish` and `ReviewStatus`.
- The ink primary changes with the choice: "Save" for Private and Link only, "Publish" for Public. Publish stays disabled until Rights is ticked.
- ReviewStatus is a Facts list (Status: In review; Sent: 2 Dec), then Listed, or Not listed with the reason in words and "Edit and resubmit".
- Moving from Public to Private opens a ConfirmDialog that names the loss: "38 learners will lose access to this version".
- Popover on desktop, sheet on phone.

**Examples**
- [v0: Private / Unlisted / Public with consequence lines](https://mobbin.com/screens/7f04012c-0c80-46cc-ba70-1b87d3f6681b) <!-- id: 7f04012c-0c80-46cc-ba70-1b87d3f6681b screens -->
- [Notion: share popover, general access, Copy link](https://mobbin.com/screens/96246e2c-bfae-4bc1-807d-769e8b09f1c1) <!-- id: 96246e2c-bfae-4bc1-807d-769e8b09f1c1 screens -->
- [ClickUp: public link field, settings, Unpublish](https://mobbin.com/screens/7f248abd-f90a-4477-a2a7-8b9aa0cbcc10) <!-- id: 7f248abd-f90a-4477-a2a7-8b9aa0cbcc10 screens -->

**Tension**: v0 fills the selected option solid ink, which competes with the ink primary. We pick a 2 px ink ring with a filled radio dot, which keeps one ink primary per view.

## 8. VersionNotice

**Pattern**: most web examples (HubSpot, Quicken, Employment Hero, Vanta) use a blocking modal with a hero image and a bullet list. Apple Messages uses an inline card under the large title: an icon, a bold title, one line, a full-width button and a × to dismiss. Meta AI shows "Version 22.0" with an "Improvements" list on its own sheet.

**Direction**: inline, never modal. A `Notice` variant `version` sits under the CourseHeader and reads "A newer version of this course is available." It has a `Changes` disclosure ("What changed": up to five lines in words, e.g. "Two new skills on recollection. One check reworded."), an ink-outline "Switch to version 4" button and a "Later" text button. Later hides the notice until the next version comes out. Switching shows a toast: "Switched to version 4. Your levels carried over. Undo". Mid-session, the notice never appears; it waits until the session ends.

**Examples**
- [Apple Messages: inline dismissible card under title](https://mobbin.com/screens/17797b0e-f928-41e5-9ce9-d31c4f009941) <!-- id: 17797b0e-f928-41e5-9ce9-d31c4f009941 screens -->
- [Meta AI: version and improvements sheet](https://mobbin.com/screens/40fb5a53-8555-4bc3-82c7-e8e3d1766434) <!-- id: 40fb5a53-8555-4bc3-82c7-e8e3d1766434 screens -->
- [HubSpot: modal what's-new (counter-example)](https://mobbin.com/screens/a2b89a62-9aa4-46af-9938-265ea73d1202) <!-- id: a2b89a62-9aa4-46af-9938-265ea73d1202 screens -->

**Tension**: the industry default is the modal. We pick inline, because a learner's place in a course matters more than our news.

## 9. ItemMenu and ReportCourse

**Pattern**
- Claude iOS: a menu headed by the item's name in small grey, then rows with leading icons (Share, Add to project, Star, Rename), and Delete last in red.
- Sora groups its rows into clusters ("Copy link" | "See less like this", "Report").
- Instagram's Meta AI feedback opens an "Add a reason" sheet: "Not relevant, Not accurate, Too repetitive, Harmful or offensive, Something else" as radio rows, with Submit disabled until one is chosen.
- Report sheets (Deepstash, eBay, Substack) list reasons as rows with chevrons or radios, add an optional "Explain the issue" field and end with a confirm alert ("Submit report?").

**Direction**
- `ItemMenu` on tutor-made items. The header is the item's own text, truncated. The three rows are "Why the tutor thinks this", "Not what I meant" and "Remove".
  - "Why" opens a popover in caption style with the tutor's reason and its source line linked in link1.
  - "Not what I meant" swaps the menu for a short reason list in place (Wrong part of the text, Wrong level, Something else plus a field), then toasts "Thanks. The tutor will ask again".
  - "Remove" acts at once and toasts "Removed 'Virtue is knowledge'. Undo", with no confirm.
- `ReportCourse`: a sheet with reasons as radio rows (Copyright, Wrong or misleading, Harmful, Spam, Something else), an optional "Tell us more" field and one ink "Send report". There is no second confirm. Afterwards a Facts list shows "Reported: today; What happens: a person reviews it within 3 days" and a Done button.

**Examples**
- [Claude iOS: menu headed by item name, Delete last](https://mobbin.com/screens/804591d7-8663-44b3-8153-3d7fe91d26b7) <!-- id: 804591d7-8663-44b3-8153-3d7fe91d26b7 screens -->
- [Instagram/Meta AI: "Add a reason" for a wrong AI answer](https://mobbin.com/screens/f81dd8cf-6c44-495c-9255-fccd96b5d9f7) <!-- id: f81dd8cf-6c44-495c-9255-fccd96b5d9f7 screens -->
- [eBay: report with reasons and optional explanation](https://mobbin.com/screens/1df7b4e4-edb9-4d79-a519-e196a1472752) <!-- id: 1df7b4e4-edb9-4d79-a519-e196a1472752 screens -->

**Tension**: red Delete is a platform convention (it is the iOS destructive role). See the Design system changes below for a destructive role.

## 10. DataList, EmptyState, ErrorState

**Pattern**
- Linear lists: group headers ("In Progress 2") with the count beside them in muted grey, 36 px rows, metadata right-aligned in columns, and group collapse.
- Linear empty states: a line-art illustration, a heading, three lines of explanation, then the primary with its shortcut drawn inside ("Create new initiative N then I") and a "Documentation" secondary. Notion's empty state is just a small icon and a grey line.
- Offline: Qantas keeps the shell (title and tab bar) and puts "You're not connected" with a "Try again" text link inside the page, plus a toast. Oura gives a checklist of fixes, with "Try again" as primary and "Start a chat" as secondary.

**Direction**
- `DataList` has the density variants `comfortable` (56 px, two lines) and `compact` (36 px, one line). Its parts are `Group` (a header with the count as its own number) and `LoadMore` (a "Show 20 more" button at the foot; no infinite scroll, so the learner can reach the footer).
- `EmptyState`: left-aligned in the content column, with no illustration and no icon above the heading. It has a serif subheading, one sentence on why it is empty and what will fill it, and at most one action. A filtered-empty variant says "Nothing matches these filters" with "Clear filters".
- `ErrorState` variants: `offline`, `failed` and `not-found`. Each keeps the shell, names what failed in words ("Couldn't load your courses"), offers one ink "Try again" and an optional quiet second action. Offline also shows what still works ("Reviews you downloaded still work"). Not found gives a "Go to your courses" link. Retrying keeps the layout and swaps the button label to "Trying…".

**Examples**
- [Linear: empty state with shortcut inside the button](https://mobbin.com/screens/5cc1bd35-b393-4c63-9b86-280b982247e0) <!-- id: 5cc1bd35-b393-4c63-9b86-280b982247e0 screens -->
- [Linear: grouped list with group counts](https://mobbin.com/screens/b230cf2f-37bf-4621-8aab-e50003d63813) <!-- id: b230cf2f-37bf-4621-8aab-e50003d63813 screens -->
- [Qantas: offline inside the page, shell kept](https://mobbin.com/screens/18f77caf-19d5-4199-98b4-a36f34096d23) <!-- id: 18f77caf-19d5-4199-98b4-a36f34096d23 screens -->
- [Oura: trouble connecting, steps to try](https://mobbin.com/screens/f529277c-9371-4aec-8380-225d82941229) <!-- id: f529277c-9371-4aec-8380-225d82941229 screens -->

**Tension**: Linear and most apps centre an illustration over the heading, which is our banned "icon above heading". We pick left-aligned text only.

## 11. Notice (toast with undo)

**Pattern**: an inverse (dark) bar with the message on the left and "Undo" on the right. On phone it is pinned about 8 px above the tab bar or bottom toolbar (Notion Mail, Quo, BMW). Linear puts it at the bottom right ("Chat deleted · Undo ×"). Meta AI uses two lines: "Reminder deleted", then the item's name in smaller type, then Undo. Kitchen Stories puts it at the top, which is less reachable.

**Direction**: `Notice` has the variants `toast | inline | version`. A toast uses an ink background and ground-colour text with a 6 px radius. It sits bottom-centre on phone above the TabBar or answer bar and bottom-left on desktop (clear of a command palette). It has two lines, the action and then the item's text, plus "Undo" as a ground-coloured text button. It stays 6 s, or 10 s for destructive actions, pauses on hover or focus, and holds at most one at a time (a new toast replaces the old). It is announced through a polite live region, and Z (or ⌘Z) triggers Undo while it shows. Errors use the same shape with the word "Couldn't" and a Retry button, never red.

**Examples**
- [Notion Mail: ink pill "Email sent, Undo" above toolbar](https://mobbin.com/screens/10cf09ea-b1cf-42b4-b096-db6e9f37c011) <!-- id: 10cf09ea-b1cf-42b4-b096-db6e9f37c011 screens -->
- [Meta AI: two-line toast naming the removed item](https://mobbin.com/screens/30cf4541-187a-4638-86c0-22e435a51e4d) <!-- id: 30cf4541-187a-4638-86c0-22e435a51e4d screens -->
- [Linear: bottom-right toast with Undo](https://mobbin.com/screens/96025326-bf5d-4fa6-a85d-72f002abffe0) <!-- id: 96025326-bf5d-4fa6-a85d-72f002abffe0 screens -->

**Tension**: none. The inverse ink surface is consistent with our ink, and it needs a token (see below).

## 12. ConfirmDialog and StepUpPrompt

**Pattern**
- AirOps: the title "Delete selected items permanently?", the consequence (including nested items), a boxed list "These items will be deleted", a "Type 'Delete'" field and the button "Yes, Delete 2 items".
- Canva: a bullet list of exactly what you lose plus a 14-day restore window.
- Vercel: names the related resources and adds a red inline line "Deleting newlandingpage cannot be undone".
- Relume, the minimal version: "You are about to delete **Untitled Project**."
- Step-up: GitBook's "Reauthenticate" offers two equal method buttons (Password, Email link). Buffer names the action ("To delete your account, please confirm your password").

**Direction**
- `ConfirmDialog` parts: `Title` (a question that names the object: "Delete 'Meno, Part 1'?"), `Loss` (a Facts or bullet list of what goes: "214 reviews, your levels on 12 skills, 3 shared links stop working"), `Recovery` (in words: "You can't undo this" or "You can restore it for 30 days") and `Actions` (Cancel focused by default, plus a destructive button whose label repeats the verb and the object: "Delete course").
- Typing the name to confirm is only for deleting a public course that has learners.
- Prefer undoable actions plus a toast over a dialog; use the dialog only when the loss is permanent or affects other people.
- `StepUpPrompt`: a small dialog titled "Confirm it's you" with one line naming the action ("to publish this course"), the available methods as equal buttons (Passkey, Email link) and Cancel. Success continues the original action automatically, without a second press.

**Examples**
- [AirOps: lists items lost, button says "Yes, Delete 2 items"](https://mobbin.com/screens/f4e2bee1-3cf3-4c30-b20a-95a192688ed1) <!-- id: f4e2bee1-3cf3-4c30-b20a-95a192688ed1 screens -->
- [Canva: what you'll lose plus restore window](https://mobbin.com/screens/f6afc3f1-6840-432d-b0f6-7ccd267feefe) <!-- id: f6afc3f1-6840-432d-b0f6-7ccd267feefe screens -->
- [GitBook: reauthenticate with method choice](https://mobbin.com/screens/a25d1396-c170-4cfd-bb17-723a22803f68) <!-- id: a25d1396-c170-4cfd-bb17-723a22803f68 screens -->
- [Buffer: auth prompt names the action](https://mobbin.com/screens/641d0f34-2538-40b1-8ad8-3dcf5760875b) <!-- id: 641d0f34-2538-40b1-8ad8-3dcf5760875b screens -->

**Tension**: all of them use a solid red destructive button plus yellow or red warning boxes. We pick no warning box (the Loss list does that job) and a destructive role button (see changes).

## 13. StatedGuess

**Pattern**: there is no direct precedent on Mobbin. The closest is AI review UI: Evernote shows per-change "Reject / Accept" inline beside highlighted text, with "1/3" navigation and "Accept all". Categorisation UIs (Swarm, Hypelist) send you to a separate picker screen, which is heavier than we want.

**Direction**: an inline sentence in caption or reading type: "I read your example as **half knowing**." The guessed value is underlined in ink at 40% (dotted), followed by a quiet "Change" link in UI small. Pressing Change expands the choices in place under the sentence as a radio row of 3–5 words ("not yet", "half knowing", "knowing"), with no popover. Choosing one rewrites the sentence and shows an inline "Undo" for 6 s. Keyboard: Tab to Change, arrows to choose, Esc to close. TUI: `[c]hange`. This becomes our own primitive, because the research found nothing to copy.

**Examples**
- [Evernote: inline accept/reject on AI edits](https://mobbin.com/screens/a21943fe-e301-4c9a-a5bb-7518e8bfc1f5) <!-- id: a21943fe-e301-4c9a-a5bb-7518e8bfc1f5 screens -->
- [Swarm: category correction on a separate screen (heavier counter-example)](https://mobbin.com/screens/4a9c452e-a047-4c59-bba3-0486de88a12a) <!-- id: 4a9c452e-a047-4c59-bba3-0486de88a12a screens -->

**Tension**: AI products highlight suggestions in colour (green and red diffs, purple). We keep the guess in ink, because hue is reserved for the tutor pointing at the stage.

## 14. KeyHints and CommandLine

**Pattern**
- Tines and incident.io palettes: a 560 px centred panel about 20% from the top with a search field, grouped sections in small muted sentence case ("Go to", "Actions"), and the selected row filled grey with a ↵ glyph. A footer strip reads "Navigate ↑↓, Select ↵, Close esc".
- Superhuman puts a single-letter keycap on the right of each row.
- Linear teaches ⌘K once during onboarding with two large keycaps.
- Dovetail's shortcut sheet groups shortcuts in two columns with small bordered keycaps.

**Direction**
- `Kbd` primitive: Atkinson Mono 12, a 1 px border at ink 15%, a 3 px radius and a min width of 20 px.
- `KeyHints` is a footer strip of `Kbd`s with verbs, shown in the palette and, on first use, in the session (above the answer bar, fading after three uses).
- `CommandLine`: a ⌘K palette with groups (Go to, This course, Session) and the shortcut in its own right column. Results show the course and skill names in serif. Empty: "No command matches 'xyz'". Pressing "?" opens a shortcut sheet.
- The TUI uses the same command list as its `:` prompt, which keeps the logic shared (`commandLine.logic`).

**Examples**
- [Tines: palette with Navigate, Select, Close footer](https://mobbin.com/screens/4dfb85c6-2603-4587-aa3b-ae572baea5dd) <!-- id: 4dfb85c6-2603-4587-aa3b-ae572baea5dd screens -->
- [incident.io: grouped actions, key hints footer](https://mobbin.com/screens/907900ee-1dca-4726-ae50-9e043eecfbe4) <!-- id: 907900ee-1dca-4726-ae50-9e043eecfbe4 screens -->
- [Linear: teaching ⌘K with keycaps](https://mobbin.com/screens/1e783aca-8b8e-4ae5-994d-284a8ddae491) <!-- id: 1e783aca-8b8e-4ae5-994d-284a8ddae491 screens -->

**Tension**: Superhuman's dark palette and VEED's mono-for-labels conflict with our rules (no dark default, mono only for keys). We use mono inside `Kbd` only.

## 15. ShareToCourse (iOS share extension)

**Pattern**: the system share sheet shows the page title and domain, the app row and an action list ("Save to Matter"). Matter's extension then opens its own sheet: "Saving..." with a spinner in the centre and three follow-up actions along the bottom (Add Tags, Take a Note, Archive). The item then appears at the top of the queue. Matter's Queue screen also has a "Get Started" card with "Save from your phone: Enable".

**Direction**: the extension sheet shows the source's title (serif) and domain, then "Add to" with the most recent course preselected as a row that opens a picker, and "New course from this" as the alternative. It has one ink "Add". On success the sheet shows "Added to Meno. The tutor will read it" with "Open" and "Done", then closes after 1.5 s if untouched. Offline: "Saved. It will be added when you're online". Rights: a public course asks the same Rights question as ShareCourse.

**Examples**
- [Matter: share extension Saving sheet with follow-up actions](https://mobbin.com/flows/1f7f30d1-a7a8-4d71-9974-36293a69e54c) <!-- id: 1f7f30d1-a7a8-4d71-9974-36293a69e54c flows -->
- [Matter: teaching the share-sheet save](https://mobbin.com/flows/143f64c0-0aa7-41cd-8b75-e12f47ddbfe6) <!-- id: 143f64c0-0aa7-41cd-8b75-e12f47ddbfe6 flows -->
- [mymind: system sheet with "Save to Matter" action](https://mobbin.com/screens/b0c5136f-e558-43e9-85a0-d5af53b8cf58) <!-- id: b0c5136f-e558-43e9-85a0-d5af53b8cf58 screens -->

**Tension**: none.

---

## Design system changes suggested
1. **Destructive role**: a `destructive` text and button role mapped to vermillion. It is used only for menu rows that remove things and the ConfirmDialog action, and is documented as separate from the conflict state. iOS will render it red anyway through `role: .destructive`.
2. **Inverse surface token**: an ink background with ground-colour text, for Notice toasts (and nothing else).
3. **Counts as their own column**: tabular numerals in UI small at ink 60%, right-aligned. This is the decision 14 way to show due counts in Nav, Group headers and filters. No red badges; the iOS tab badge is tinted ink.
4. **New primitives**: `Kbd`, `Sheet` (bottom sheet on phone, side sheet or popover on desktop; shared by FilterBar, ShareCourse, ReportCourse and AccountMenu), `Command` (a copyable mono block) and `Pulse` (a status dot, still under reduced motion).
5. **Chip radius**: fixed at 6 px, with a selected state that has an ink 2 px ring. Never a filled pill when an ink primary is on screen.
6. **Empty and error states**: explicitly no illustrations; text-first and left-aligned.
7. **Phone shell**: use the native TabView and system badges, unbranded, rather than drawing our own bar.
8. **Selected option** in radio cards: a ring, not a fill, to protect "one ink primary per view".

## Top 10 examples to save
1. 7f04012c-0c80-46cc-ba70-1b87d3f6681b screens (v0 share visibility)
2. d5e25ee0-a30a-4bbe-bc78-e2fb213e811d screens (Graphite auto-advancing steps)
3. 4e6c7cbe-e04b-4e38-a342-5f63ed88eec2 screens (Claude connect terminal)
4. 96025326-bf5d-4fa6-a85d-72f002abffe0 screens (Linear sidebar counts plus undo toast)
5. f4e2bee1-3cf3-4c30-b20a-95a192688ed1 screens (AirOps confirm lists the loss)
6. 730866d9-5638-404f-a006-4864ec88951c screens (Airbnb filter sheet with count CTA)
7. 4dfb85c6-2603-4587-aa3b-ae572baea5dd screens (Tines palette key hints)
8. 7ffbd4f0-78d1-49be-bf0d-9c90cac00e8c flows (Brilliant onboarding, level as example)
9. 1f7f30d1-a7a8-4d71-9974-36293a69e54c flows (Matter share extension)
10. 30cf4541-187a-4638-86c0-22e435a51e4d screens (Meta AI two-line undo toast)
