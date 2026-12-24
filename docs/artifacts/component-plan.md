# Socratic tutor: component plan

Written Dec 15, 2026. Last updated Dec 19, 2026

The tutor needs 90 components across the app shell and ten screens, built from the design system's primitives. Every component is one contract with a view per surface: a logic file that imports no renderer, and a web and an iOS view of it. The terminal views come after both (decision 25). The owner's answers of December 16 are folded in: full apps on iOS and in the terminal, course editing in the app, a page for browsing public courses, and correcting a grade instead of rating your own recall.

**Where it stands.** Of the 90, 81 are built: 79 on the web and iOS, and two emails. Five became part of something else, one was dropped, and three belong to a single surface and come later. [Components built so far](#components-built-so-far-2026-12-19) lists them. The screens come next, in Wave 3.

**How to read the tables.** They are the plan of December 15, and they still say what each component holds, which options it has and which states it goes through. What changed since is how it's put together: the plan gave each component named parts, and the code has one function that takes options (decision 29). So read "Parts" as what is in the component, not as names you can import. The code examples show the real functions.

## How the layers fit

Four layers, each built only from the one below it. Components and primitives both split into a shared contract and one view per surface, so the web, the iOS app and later the terminal show the same thing from the same logic.

1. **Tokens** (`packages/design-system/src/tokens.ts`): colour roles, type roles, space, radius, motion. Plain values every surface reads.
2. **Primitives**: building blocks with no tutor meaning, like a stack, a pressable, a signal or a time. Each has a contract in `packages/design-system/src/options/` (its options, and what they mean) and an implementation in `web/` and `native/`. On the web, the interactive ones take their behaviour from `effect/ui/kit`.
3. **Components**: pieces that mean something in the tutor, like a level meter, a stated guess or a skill map. Each is a folder in `packages/ui/src` with a renderer-free `name.logic.ts` and a view per surface (`name.web.ts`, `name.native.ts`), exported under the same name. Components take view models and send messages; they never fetch.
4. **Screens**: Today, Session, Course and the rest. A screen composes components and owns the queries and commands.

The web surface also covers the MCP App that shows a beat inline in claude.ai, as a compact layout of the session.

Decision 8, that the system ships no built-up components, holds for the design-system package: components live in their own package beside it, as owned source in the way shadcn components are. The session pieces that began as primitives (Caption, Guess, Item and ItemActions, StepDots, AskBar) are now components: `Caption`, `StatedGuess`, `ItemMenu`, `StepDots` and `AnswerBar`.

## Composition rules

These ten rules apply to every component below. The first four began as shadcn's patterns (compound parts, `asChild`, `cva` variants, `data-slot`). Building the first components showed that one function does the job until a second arrangement exists, so they read differently now.

1. **One function, with options.** A component is a function of the builder and its options: `LevelMeter(h, { skill, level })`. A part is split out only when a screen needs another arrangement (decision 29). Content that the caller draws goes in as an argument after the options, or as a small record of slots (`AppShell`, `SessionShell`).
2. **A different element is a different component.** There is no `as` option. A link that looks like a button is a `NavLink` with `emphasis` (decision 26), because a link and a button need different things on each surface. On the web, the layout primitives still decorate an element you give them: `stack(h.section, { gap: 4 })`.
3. **Options are data, declared once.** A component's options live in its logic file, and so does everything worked out from them: the words, the state of each part, which button is there. The views read that and draw it. There is no `variants()` helper, since a TypeScript type and a plain function do the same work.
4. **Classes and words are the handles.** A web view's own classes start with `c-`, and a test fails if one has no style or a style has no use. Tests find things by role and words, as a learner would. There is no `part()` helper or `data-part`.
5. **Controlled by default.** Options go in and the caller's own messages come out (`onPick`, `onChange`, `onToggle`). A component keeps a model only for UI state that nothing else needs; `StatedGuess` does, for its open choices and its Undo.
6. **States are a tagged union.** Each logic file exports its states (for example `Idle`, `Sending`, `Sent`, `Failed`). Views match on them, and each state listed in this plan is a state of its exhibit in the [gallery](component-gallery.md).
7. **Rows are data too.** A list takes its rows as records. Where a row ends in something the caller draws, such as a level, the record carries it.
8. **Data in, no fetching.** Components take view models (`SkillView`, `CheckView`) and the screen passes them from its queries. A component that shows fetched data also has a loading state built on `Skeleton`.
9. **The owner's rules are built in, not remembered.** Anything the tutor made from the learner's words is wrapped in `ItemMenu`, so "Why the tutor thinks this" is an action and never a label. The tutor's guesses render as `StatedGuess` with Change. Several values go in `Facts`, never joined by a separator (decision 14). What the learner adds lands in the thing it's about, drawn with the `own` signal, never in a separate transcript. One primary action per view.
10. **Accessible by construction.** Behaviour comes from the kit on the web and from native controls on iOS; every signal carries words for screen readers (`describeSignal`); every live change goes through `Announce`.

## Primitives

The plan kept six primitive modules, moved the session module to components, and added 29 primitives: 19 general ones and 10 field primitives. Each general one is here because at least two components below need it; each field primitive is a control that a component needs.

### Built so far (2026-12-19)

In `code/packages/design-system`, on web and iOS unless noted, each with an exhibit in the gallery:

- **General:** Icon, Time, Meter, Facts, StepList, Notice, Band, Command, Kbd, Skeleton, Disclosure, NavLink, Tabs, Scroll, Announce, and `shortcuts` (web only).
- **Action:** Pressable and TextField, as planned, except that a link that looks like a button is a `NavLink` with `emphasis`.
- **Fields:** ChoiceGroup, Switch, Checkbox, SecretField and CodeField. SelectField, DateField, TimeField, Slider and FileDrop are web only until there's a Swift module for the system's pickers.
- **Overlays:** Dialog, Sheet, Peek, Menu and Toast. The plan's `overlay` became these five.
- **Charts and graph:** LinePlot, BarPlot and Graph. The plan's `Plot` became the first two, and `Edge` is part of `Graph`.

Left to the components, and how each came out:

- **`selectable`** is part of `Passage`. The learner presses whole reference units (80d, 80e), which works the same on the web, on iOS and from a keyboard. Highlights are stored as exact spans, so picking single phrases can come later.
- **`draggable` and `dropTarget`** aren't built. No component drags anything yet; editing a map goes through `ItemMenu`.
- **Editing a `CodeLine`** is part of `CodeWalk`.
- **`variants` and `part`** aren't needed (decision 29).
- **`Embed`** isn't needed, because pictures in a session are our own drawings (decision 32).

Where this list and the tables below differ, this list is right, and decisions 26 and 28 in `DECISIONS.md` say why.

### What stays and what changes

| Module | Primitives today | Change |
| --- | --- | --- |
| layout | `stack`, `row`, `grid`, `box`, `grow`, `Divider`, `Spacer` | Unchanged. The contract maps the space scale to points on iOS and to cells in the terminal. |
| text | `text`, `Text`, `Span`, `Heading`, `ScreenReaderOnly` | Unchanged. |
| action | `Pressable`, `TextField` | `Pressable` always takes its words as `label`, and has an icon-only form. A link that looks like a button is a `NavLink` with `emphasis` (decision 26). `TextField` takes `kind` (text, email, url, search) and `multiline`. |
| signal | `signal`, `Mark`, `describeSignal`, `hasSignal` | Unchanged. Gains a terminal form for each signal (see the surface table). |
| stage | `Scene`, `SceneBar`, `SceneBody`, `Node`, `Join`, `Track`, `Point`, `Code`, `CodeLine`, `Token` | `Scene` takes `size` (full, compact) for previews and the inline MCP App. |
| clock | `Word`, `wordState`, `revealedAt` | Unchanged. |
| session | `Caption`, `Guess`, `Item`, `ItemActions`, `StepDots`, `AskBar` | Moves to components as `Caption`, `StatedGuess`, `ItemMenu`, `StepDots` and `AnswerBar`. |

### New general primitives

As planned on December 15; [Built so far](#built-so-far-2026-12-19) has the names they ended up with.

| Primitive | What it does | Needed by | Web build |
| --- | --- | --- | --- |
| `variants` | Declares a component's variants, defaults and compound rules once; returns data attributes on the web and a style key elsewhere | Every component with a variant | Not built (decision 29) |
| `part` | Names a part so styles, tests and per-surface views can find it | Every component | Not built (decision 29) |
| `Icon` | One small fixed set of icons, sized to the text role, hidden from screen readers unless labelled | ItemMenu, Nav, AgentMark, MissingEvidence, CopyField | Inline SVG |
| `Time` | A date or time in the learner's zone: relative ("in 3 days"), day ("Friday"), date or clock, with the exact time for screen readers | Due, Provenance, EvidenceList, DataExport, RetentionCurve | `<time datetime>` |
| `overlay` | The surface of anything that floats: popover, dialog, sheet, toast; elevation, scrim and motion | WhyPanel, Citation, ConfirmDialog, SourcesSheet, Notice | Built as `Peek`, `Dialog`, `Sheet`, `Menu` and `Toast`, over the kit |
| `Meter` | A value against a range, continuous or in steps, with its words for screen readers | LevelMeter, CourseProgress, AddSource | Kit Meter and Progress |
| `Plot` | Small chart parts: frame with scales, line, area, cells, rule and a labelled mark | RetentionCurve, ReviewForecast | Built as `LinePlot` and `BarPlot` (decision 28) |
| `Edge` and `graph` | Connects any two stage nodes, and lays out a small directed graph | ArgumentMap, SkillMap | Built as `Graph`: SVG paths over a layered layout |
| `selectable` | Lets the learner select a span of text as an answer and reports it by reference | Passage, Reader, PassageNote | Part of `Passage`, by whole reference unit |
| `draggable` and `dropTarget` | Drag a node to a place or into an order, with a keyboard pick-up and put-down | ArgumentMap, DiagramScene, SkillMap editing | Not built |
| `shortcut` and `Kbd` | Declares key bindings in logic so every surface binds the same keys, and shows a key | SessionShell, StepDots, KeyHints, AnswerBar, CommandLine | `HtmlKeyboard` |
| `Announce` | Says a change to screen readers, politely or at once | AnswerBar, LevelChange, Notice, Caption | `aria-live` region |
| `skeleton` | A placeholder in the shape of what's loading | The `Loading` part of every data-bound component | CSS block |
| `scroll` | A scroll area, and a virtual list for long lists | DataList, HistoryList, Reader | Kit ScrollArea and VirtualList |
| `NavLink` | A link to a typed route, marked when current | Nav, CourseCard, SkillMap, DueReviews | `<a>` over `Router` |
| `Facts` and `Fact` | Labelled values, each in its own place, so values are never joined by a separator | SourceList, ConnectedAgents, Tokens, CourseCard, SessionSummary | Description list |
| `Tabs` | Switches between views that share a place | Settings, the Course screen | Kit Tabs |
| `Disclosure` | Shows more in place | Misconceptions, EvidenceList, WhyPanel on a phone | Kit Collapsible |

### New field primitives

All ten keep one set of options on every surface, with a label always present and errors under the field. `SelectField` and `TimeField` are the browser's own controls rather than the kit's (decision 26).

| Primitive | Kit component | Needed by |
| --- | --- | --- |
| `ChoiceGroup` | RadioGroup, or ToggleGroup when segmented | StatedGuess choices, ConfidencePicker, ShareCourse, Appearance, Tokens |
| `Switch` | Switch | Nudges |
| `Checkbox` | Checkbox | ShareCourse rights answer |
| `SelectField` | The browser's own `<select>` | FilterBar |
| `FileDrop` | FileDrop | AddSource |
| `SecretField` | Input over `Schema.Redacted`; starts empty, shows only the last four once saved | TutorKey |
| `DateField` | DateField | AgeGate |
| `TimeField` | The browser's own time input | Nudges |
| `CodeField` | OTPField | DeviceCode |
| `Slider` | Slider | Appearance (reading pace) |

### How primitives render on each surface

| Family | Web | iOS | Terminal |
| --- | --- | --- | --- |
| Layout | Flex and grid from data attributes | Native stacks; space scale in points | Boxes in cells; space steps 0 to 2 become no cell, 3 to 5 one cell, 6 and up two |
| Text roles | Source Serif 4 and Atkinson Hyperlegible Next | Same faces, scaled with Dynamic Type | Terminal font; roles map to bold, dim and italic |
| Signals | Hue plus form | Hue plus form | Links underlined in their hue, agree bold, conflict struck through, attention reversed, own dim and italic; the form carries the meaning without colour |
| Pressable and fields | Kit behaviour | Native controls | Focus marked with brackets, Enter to press |
| Overlay | Popover, dialog, sheet, toast | Native sheets and popovers | A pane over the screen, or the status line for toasts |
| Icon | SVG set | A mapped SF Symbol per icon | One glyph per icon, with a plain-text fallback |
| Plot | SVG | Native drawing | Braille and block characters |
| Edge and graph | SVG paths | Native paths | An indented tree with box-drawing lines |
| Select and drag | Pointer and keyboard | Native text selection and drag | Keyboard only: move a cursor, mark a span, pick up and put down |
| Shortcut | Keyboard handlers | Hardware keyboard commands | The main way in |
| Announce | Live region | Accessibility announcement | Status line |

## Components used on every screen

Twenty components appear on several screens. The session's own components follow in their section.

### Components built so far (2026-12-19)

In `code/packages/ui`, on the web and iOS, each with an exhibit in the gallery.

On the main line:

- **Session:** Caption, StatedGuess, ItemMenu, StepDots and AnswerBar.
- **Every screen:** PageHeader, Section, EmptyState, ErrorState, DataList, LevelMeter, MissingEvidence, Due, Provenance, Citation, WhyPanel and ConfirmDialog.
- **Today:** TodayScreen, AgentActivity and ConnectAgent. The web app's page and the gallery draw the same TodayScreen. TodayScreen isn't in the plan's 90.

Wave 2 adds four sets. Each has its own barrels (`@tutor/ui/<set>/{logic,web,native}`) and stylesheet, so the four could be built side by side. Wave 3 merges the branches, lists their exhibits in the gallery and puts the components on screens.

| Set | Branch | Components |
| --- | --- | --- |
| `corpus` | `cont/corpus-ui-docs` | Passage, PassageNote, SourcesSheet, Reader, SourceList, AddSource, SavedBeats, ShareCourse, VersionNotice, CourseCard, CourseBrowser, ReportCourse, StartCourse |
| `dashboard` | `cont/dashboard-ui` | AppShell, Nav, AccountMenu, LiveStatus, FilterBar, CourseHeader, SkillMap, LevelLadder, RaiseLevel, RetentionCurve, EvidenceList, Misconceptions, CorrectGrade, HistoryList |
| `session-stage` | `cont/session-stage` | SessionShell, SessionBar, SteerMenu, ReplayBanner, TutorWaiting, LeaseNotice, KeyHints, Stage, ArgumentMap, Timeline, CodeWalk, DiagramScene, ArtifactScene, ChoiceAnswer, ConfidencePicker, LevelChange, SessionSummary, FinalCheck |
| `account` | `cont/account-auth-ui` | SignInForm, CheckEmail, MagicLinkLanding, AgeGate, ConsentScreen, DeviceCode, StepUpPrompt, Profile, ConnectedAgents, Tokens, DataExport, DeleteAccount, Nudges, Appearance, TutorKey, MagicLinkEmail, NudgeEmail |

The `corpus` set also has `passage/refs.logic.ts`, which splits a source by Stephanus page or heading, reads `[[Meno 82b]]`, and refuses a quote that isn't in the text it cites.

Not built, and why:

- **CopyField** is the `Command` primitive, and **Notice** is `Notice`, `Band` and `Toast`.
- **AgentMark** is a name in `agentNames`. A badge can come if a name alone turns out to be hard to spot.
- **DueReviews** and **CourseProgress** are parts of TodayScreen, since nothing else shows them.
- **ReviewForecast** was dropped from Today as agreed (decision 33).
- **DueWidget**, **ShareToCourse** and **CommandLine** belong to the iOS and terminal apps, and come with them.

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| PageHeader | Root, Title, Description, Actions, Back | size: page, section | none | `stack`, `row`, `Heading`, `text`, `NavLink`, `part` |
| Section | Root, Heading, Body, Footer | spacing: regular, tight | none | `stack`, `Heading`, `Divider` |
| StatedGuess | Root, Text, Change, Choices, Undo | placement: inline, block | Stated, Choosing, Changed (with Undo), Settled | `text`, `Pressable` (bare), `ChoiceGroup`, `signal` (own once changed), `Announce` |
| ItemMenu | Root, Trigger, Menu, Action | actions: tutorMade (why, not what I meant, remove), learnerMade (edit, remove), source (open passage) | Closed, Open, Removed (with Undo) | `part`, `Icon`, `overlay`, kit Menu, `Announce` |
| WhyPanel | Root, Claim, Evidence, Sources, Close | form: popover, sheet, inline | Loading, Ready, Failed | `overlay`, `stack`, `text`, `Disclosure`, `skeleton` |
| Provenance | Root, Author, Time | layout: inline, block | none | `row`, `text` (muted), `Time` |
| AgentMark | Root, Icon, Name | size: small, regular | none | `Icon`, `text` |
| LevelMeter | Root, Segments, Label | size: small, regular; label: shown, hidden | Level 0 to 5, Requested (raise pending), Changed (for one beat after a change) | `Meter` (6 steps), `text`, `signal` (attention on change), `Announce` |
| Due | Root, Time | emphasis: plain, strong | Overdue, Now, Today, Later, None | `Time`, `text` |
| Citation | Root, Ref, Peek | form: inline (in a sentence), chip (in a list) | Resolved, Unshared (text not in this course's shared version) | `Mark`, `overlay`, `text` (reading role) |
| EmptyState | Root, Message, Action | size: page, section | none | `stack`, `text`, `Pressable` |
| ErrorState | Root, Message, Retry | size: page, inline; cause: offline, failed, notFound | none | `stack`, `text`, `Pressable`, `Announce` |
| ConfirmDialog | Root, Title, Body, Confirm, Cancel | weight: plain, destructive (the words say what is lost) | Open, Working, Failed | `overlay` (dialog), kit AlertDialog, `Pressable`, `text` |
| Notice | Root, Message, Action, Close | kind: info, undo | Entering, Shown, Leaving | `overlay` (toast), kit Toast, `Announce`, `Pressable` |
| StepUpPrompt | Root, Message, Send, Sent | form: dialog, page | Idle, Sending, Sent, Failed | `overlay`, `text`, `Pressable`, `Announce` |
| FilterBar | Root, Filter, Clear | none; on iOS and in the terminal a filter is segments when it has up to four short choices, else a list | None active, Active | `row` (wrap), `SelectField`, `ChoiceGroup`, `Pressable` (bare) |
| DataList | Root, Row, Group, Empty, Loading, More | density: comfortable, compact; virtual: on, off | Loading, Empty, Ready, LoadingMore | `scroll`, `stack`, `Divider`, `skeleton` |
| KeyHints | Root, Hint | form: inline, footer (terminal), sheet (help) | none | `shortcut`, `Kbd`, `text` (muted) |
| CopyField | Root, Value, Copy | value: code, link | Idle, Copied | `text` (code role), `Pressable`, `Icon`, `Announce` |
| MissingEvidence | Root, Requirement, Mark | layout: list, inline | Each requirement Met or Unmet | `stack`, `Icon`, `text`, `signal` (agree when met) |

```ts
PageHeader(h, { title: "Meno's paradox", back: { label: "Today", href } },
  Pressable(h, { label: "Start session", emphasis: "primary", onPress: Start }))

StatedGuess(h, { key: "reading", lead: "I read your example as", value: "half", readings, onChange: GotReading })
// "I read your example as half knowing.", with Change beside it and Undo after a change

ItemMenu(h, { key: node.id, name: node.text, made: "tutor", open, onToggle: ToggledMenu, onPick: PickedAction })

Provenance(h, { by: "claude_code", at, now })
// "Claude Code" and "3 days ago" in their own places, never joined by a separator

LevelMeter(h, { skill: "Recollection", level, size: "full" })   // "Level 3: uses it unaided"
Due(h, { at: skill.dueAt, now })
Citation(h, { key: "c1", label: "Meno 82b", title: "Meno 82b", passage, reader, open, onToggle: ToggledCitation })
ConfirmDialog(h, { key: "revoke", open, title: "Revoke this token?", recovery: "You can make another one.", confirm: "Revoke token", onConfirm, onClose })
DataList(h, { label: "Courses" }, courses.map((c) => ({ key: c.id, title: c.title, href: c.href, ends: [LevelMeter(h, c.next)] })))
MissingEvidence(h, { to: 4, requirements: [{ words: "A correct check on a different day", met: false }] })
```

## App shell and navigation

Four components frame every signed-in screen. The session hides most of the shell so the stage fills the screen.

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| AppShell | Root, Nav, Main, Status | layout: web, phone (tab bar), session (chrome hidden), terminal (header and key-hint footer) | SignedIn, SignedOut, Offline | `grid`, `stack`, `part`, `shortcut` |
| Nav | Root, Item, Count | orientation: vertical, horizontal, tabBar | Item Current or not | `stack`, `row`, `NavLink`, `Icon`, `text` (numeric) |
| AccountMenu | Root, Trigger, Item | none | Closed, Open | kit Menu, `overlay`, `Icon` |
| LiveStatus | Root, Indicator, Label | none | Connecting, Live, Offline | `row`, `text` (muted), `Icon`, `Announce` |

```ts
AppShell(h, {
  layout: "web",
  state: { _tag: "SignedIn" },
  nav: { label: "Main", items: [
    { key: "today", label: "Today", href: todayHref, current: true, count: due, counted: "reviews due" },
    { key: "settings", label: "Settings", href: settingsHref }
  ] }
}, { main: page, status: LiveStatus(h, { state: "live" }), account: AccountMenu(h, account) })
```

An item's `count` shows in its own place beside the label, not in the label's text, and `counted` says what it counts to a screen reader.

## Sign-in and connecting agents

Six components cover web sign-in by magic link, the age gate, the OAuth consent page agents send learners to, and signing in from the terminal.

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| SignInForm | Root, Email, Submit, Terms | form: page, inline (inside StepUpPrompt) | Idle, Sending, Sent, Failed, Limited | `stack`, `TextField` (email), `Pressable` (primary), `text`, `Announce` |
| CheckEmail | Root, Address, Resend, ChangeEmail | none | Waiting, Resent, ResendLater (with `Time`) | `stack`, `text`, `Pressable`, `Time` |
| MagicLinkLanding | Root, Message, Action | none | SigningIn, Expired, Used, OtherDevice | `stack`, `text`, `Pressable`, `skeleton` |
| AgeGate | Root, Question, BirthDate, Continue, Blocked | none | Asking, Passed, Blocked | `DateField`, `text`, `Pressable` |
| ConsentScreen | Root, Client, Redirect, Scopes, Warning, Approve, Deny | request: connect, stepUp (manage scope) | Idle, Approving, Denied, BadRequest | `stack`, `Facts`, `text`, `Icon`, `signal` (attention on Warning), `Pressable` |
| DeviceCode | Root, Code, Address, Status | side: show (terminal), enter (web) | Waiting, Approved, Expired | `text` (code role), `CodeField`, `CopyField`, `Announce` |

```ts
ConsentScreen(h, {
  request: "connect",
  state: { _tag: "Idle" },
  clientId: "https://claude.ai/oauth/client.json",   // it shows the host this proves, never a name the app gives itself
  redirectUri,                                       // and warns when it goes back to an app on this computer
  scopes: ["tutor:read", "tutor:write"],             // in plain words: "See your courses and levels"
  onApprove: Approved,
  onDeny: Denied
})

DeviceCode(h, { key: "device", side: "show", code: "WDJB-MJHT", address: "tutor.example/device", state, copied, onCopy, onRestart })
```

The age gate asks for the learner's own date of birth; the learner types it, and the app never fills it.

## First run

Two components take a new learner from nothing to a first session, stating guesses rather than asking.

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| StartCourse | Root, Prompt, Guess, Shared, Start | source: blank, fromSharedLink | Empty, Guessed, Creating, Failed | `stack`, `TextField`, StatedGuess, CourseCard, `Pressable` (primary) |
| ConnectAgent | Root, Option, Steps, Status | agent: claudeCode, claudeAi, hostedHere | Waiting, Connected | `stack`, `ChoiceGroup`, CopyField, AgentMark, `Announce` |

```ts
StartCourse(h, {
  key: "start",
  source: "blank",
  state,                      // Empty, Guessed, Creating or Failed
  goal,                       // "What do you want to learn?"
  guesses: [{ key: "edition", lead: "I'll teach from", value: "jowett", readings: editions, onChange: PickedEdition }],
  onGoal: TypedGoal,
  onStart: PressedStart       // the one primary
})

ConnectAgent(h, { key: "connect", open, way: "claude_code", address, copied, agent, next, onPick, onCopy, onClose })
// `address` is the site's own hostname and /mcp. It notices by itself when an agent has come.
```

The diagnostic placement itself runs in the session, with SkillMap in its `placing` state.

## Today

The home screen: what's due, what's in progress, and what an agent is doing right now. It is built as one component, `TodayScreen`, which holds what the plan called DueReviews and CourseProgress; only `AgentActivity` stands alone. ReviewForecast was dropped (decision 33).

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| DueReviews | Root, Summary, List, Item, Review | size: full, compact (widget and terminal) | Loading, NoneDue, Due, Overdue | `stack`, `text`, DataList (its `go` slot), Due, LevelMeter |
| CourseProgress | Root, Title, NextSkill, Progress, Resume | layout: row, tile | InProgress, AwaitingRetentionCheck, Mastered | `box`, `stack`, `Meter`, `text`, `Pressable`, `NavLink` |
| AgentActivity | Root, Agent, Course, Watch | none | Active, Idle | `row`, AgentMark, `text`, `NavLink`, `Announce` |
| ReviewForecast | Root, Plot, DayLabel, Table | span: twoWeeks, month | Empty, Ready | `Plot` (cells), `Time`, `text`, `ScreenReaderOnly` (the same numbers as a table) |

```ts
TodayScreen(h, { now, teaching, reviews, courses, agent, all, onShowAll: ShowedAll, onConnect: PressedConnect })
// who is teaching, the reviews that are due, each with its own Review, then the courses (decision 33)

AgentActivity(h, { agent: "claude_code", course: "Meno's paradox", href: sessionHref })
// "Claude Code is teaching Meno's paradox", and a link to follow along
```

## Session

Twenty-two components make the session screen the owner approved: the stage is the thing being worked on, the tutor's words are captions on it, the learner answers on the stage or in a bar that only waits, and earlier beats replay from the dots. There is no chat panel and no transcript.

### Frame and controls

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| SessionShell | Root, Bar, Stage, Captions, Answer, Dots, Hints | layout: desktop, phone (captions at the stage's foot), inline (MCP App in claude.ai), terminal | Starting, Playing, AwaitingAnswer, AwaitingTutor, Replaying, Paused, Ended, LeasedElsewhere, Offline | `Scene`, `grid`, `stack`, `shortcut`, `Announce` |
| SessionBar | Root, Title, Source, Steer, End | none | none | `SceneBar`, `row`, `text`, Citation, `Pressable` (bare) |
| SteerMenu | Root, Trigger, Command | none | Closed, Open | kit Menu, `overlay`, `shortcut` |
| StepDots | Root, Dot | density: full, compact (phone shows the current step's words only) | Each dot Past, Current or Future; Replaying | `Pressable`, `shortcut` (arrow keys), `ScreenReaderOnly` |
| ReplayBanner | Root, Message, Return | none | none | `row`, `text`, `Pressable`, `shortcut` |
| TutorWaiting | Root, Agent, Message | none | Waiting, Slow, Lost | `row`, AgentMark, `text`, `Announce` |
| LeaseNotice | Root, Agent, Message, Watch, Continue | none | none | `stack`, AgentMark, `text`, `Pressable` |

SteerMenu holds the learner's ways to steer that SKILL.md already names: "Harder", "Easier" and "Just tell me". They become actions on the session rather than words to type.

### The stage and its scene kinds

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| Stage | Root, Scene | kind: argumentMap, passage, timeline, codeWalk, diagram, artifact; size: full, compact | Focusing (something carries a signal, the rest dims), Answering (pressable parts live), Replaying | `Scene`, `SceneBody`, `signal` |
| ArgumentMap | Root, Premise, Conclusion, Join, Edge, Own | layout: converging, chain, graph | Each node Idle, Linked, Agreed, Struck, Attention, Own, Pressable, Pressed | `Node`, `Join`, `Edge`, `graph`, `signal`, `draggable`, ItemMenu |
| Passage | Root, Unit, Ref, Phrase, Highlight, Note | extent: excerpt, full | Reading, Selecting, Selected | `text` (reading role), `Mark`, `selectable`, `signal` (own), ItemMenu |
| Timeline | Root, Point, Label, Range | axis: horizontal, vertical | Each point Idle or signalled | `Track`, `Point`, `signal`, `Time` |
| CodeWalk | Root, Line, Token, Note, Edit | mode: read, edit | Focusing, Editing, Submitted | `Code`, `CodeLine`, `Token`, `TextField` (multiline) |
| DiagramScene | Root, Board, Outline | none | Loading, Ready, CheckFailed | On the web, effect-diagram 3.0.0: `DiagramView` for a drawing and `BoardView` for a live board. `Graph` stands in when it can't draw, and while a part can be pressed. iOS has `Graph`, or the outline for a type `Graph` can't draw. `signal`, `Disclosure` |
| ArtifactScene | Root, Block, Loading, Failed | size: inline, full | Loading, Ready, Answered, Failed | Each block drawn with the surface's own component (Passage, ChoiceAnswer, `Plot`, CodeWalk and others), `skeleton`, `Announce` |

On the terminal, ArgumentMap draws as an indented tree, Passage as reflowed text with its marks, DiagramScene as its outline, and ArtifactScene draws its blocks with terminal components, charts and diagrams as text. An artifact is a list of our own blocks: an agent can't send HTML, and there is no frame to put it in (decision 32).

### Words, answers and what comes back

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| Caption | Root, Word, Phrase, Citation, Ask | voice: said, ask (the Socratic question, heavier), earlier (a replayed beat, quieter) | Revealing, Revealed | `Word`, `revealedAt`, `Mark`, Citation, `Announce` (the whole sentence once revealed) |
| AnswerBar | Root, Selection, Input, Send, Hint | none | Empty, Typing, Sending, Sent (becomes an Own node on the stage), Failed | `TextField`, `Pressable` (primary only with text), `signal` (own), `shortcut`, `Announce` |
| ChoiceAnswer | Root, Option | form: onStage (the options are stage nodes), list | Idle, Picked, Submitted | `Node` (pressable), `ChoiceGroup`, `signal` (own) |
| ConfidencePicker | Root, Option, Skip | none | Asking, Picked | `ChoiceGroup` (segmented), `text` |
| LevelChange | Root, Skill, Meter, Missing | change: raised, lowered, refused | Shown, Settled | LevelMeter, MissingEvidence, `text`, `signal` (agree when raised), `Announce`, ItemMenu |
| SourcesSheet | Root, Passage, OpenInReader, Close | form: sideSheet, bottomSheet, pane (terminal) | Closed, Open, Loading | `overlay` (sheet), kit Drawer, Passage, Citation |
| SessionSummary | Root, Covered, Struggled, Next, NextReviews, LevelChanges, Done | size: full (end of session), short (Today and History) | none | `stack`, `text`, `Facts`, Due, LevelMeter, ItemMenu, Provenance |
| FinalCheck | Root, Message, Start, RetentionCheck | stage: offered, passed, mastered | none | `text`, Due, `Pressable`, `signal` (agree when mastered) |

AnswerBar shows what the learner pressed on the stage, so an answer like "this premise, because…" goes as one: the pressed node and the typed reason together.

```ts
// The approved session screen, the same on the web and on iOS
SessionShell(h, {
  layout: "desktop",
  state: { _tag: "AwaitingAnswer" },
  agent: "claude_code",
  bar: { title: "Meno's paradox", source, steer, onEnd: PressedEnd },
  label: "Meno's argument",
  beat,                                                 // what the tutor says, and the one question
  revealed,
  steps: { count: 5, current: 4, onStep: Replayed },
  answer,                                               // the AnswerBar's options
  keys: sessionKeys
}, {
  scene: ArgumentMap(h, { key: "map", scene, guess, state: "answering", selectedId, onPress: PressedPart, menu })
})
```

## Course and corpus

Ten components cover a course: its skill map, its sources, saved beats, sharing and versions, and finding public courses. All are built; the catalogue behind most of them comes with M3.

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| CourseHeader | Root, Title, Owner, Visibility, Version, Actions | viewer: owner, learner, visitor | none | PageHeader, `text`, `Icon`, `Facts`, `Pressable` |
| SkillMap | Root, Node, Edge, Own, Row, Group | layout: graph, outline (rows, for phones and the terminal); mode: view, placing (diagnostic running), editing (owner) | Each skill Locked, InProgress, Due, AtTarget, Mastered, Placing | `graph`, `Edge`, `Node`, LevelMeter, Due, `signal` (own for personal edits, attention for due), `draggable`, `NavLink`, ItemMenu |
| SourceList | Root, Source, Details, Actions | none | Each source Ingesting, Ready, Failed, NotShared | DataList, `Facts`, `text`, `Icon`, ItemMenu |
| AddSource | Root, Input, Guess, Progress, Result | input: search, url, upload | Idle, Searching, Guessed, Ingesting (with its step), Reused, Ready, Failed | `TextField` (search, url), `FileDrop`, StatedGuess, `Meter` (job steps), `Announce` |
| SavedBeats | Root, Beat, Preview, Pin | layout: grid, list | Each beat Saved or Pinned | `grid`, `Scene` (compact), `text`, `Pressable`, ItemMenu |
| ShareCourse | Root, Visibility, Link, Rights, Publish | none | Private, LinkOnly, Public, Publishing, NeedsRightsAnswer, Checking, Rejected | `ChoiceGroup`, CopyField, `Checkbox`, `text`, `overlay` (dialog), `Pressable` |
| VersionNotice | Root, Message, Changes, Switch, Later | none | none | `box`, `stack`, `text`, `Pressable` |
| CourseCard | Root, Title, Description, Facts, Owner, Open | layout: row, tile | none | `box`, `stack`, `text`, `Facts`, `NavLink` |
| CourseBrowser | Root, Search, Results, Empty | none | Loading, Ready, Empty | `TextField` (search), `grid`, DataList, CourseCard |
| ReportCourse | Root, Reason, Details, Send | none | Idle, Sending, Sent, Failed | `overlay` (dialog), `ChoiceGroup`, `TextField` (multiline), `Pressable` |

```ts
SkillMap(h, { key: "map", label: "Skills in Meno's paradox", layout: "graph", mode: "view", now, skills, edges, menu })

AddSource(h, {
  key: "add",
  state,                      // Idle, Searching, Guessed, Ingesting, Reused, Ready or Failed
  input: "search",            // or an address, or a file
  value,
  title: "Meno",
  guess: { lead: "I'll add", value: "jowett", readings: editions, onChange: PickedEdition },
  onInput, onUpdate, onFind, onAdd, onAgain, onRetry, onDone
})

SourceList(h, { key: "sources", sources: [
  { key: "meno", title: "Meno", state: SourceState.Ready(), edition: "Third edition, 1892", translator: "Benjamin Jowett", licence: "Public domain" }
] })
// each fact in its own place: Edition, Translator, Licence

ShareCourse(h, share)         // private, by link or public, with the rights question before anything is published
CourseBrowser(h, browse)      // a search field over CourseCards
```

The learner's own changes to a course's map (a skill split, a skill added) draw as `own` nodes on the same map, not in a separate list.

## Reader

Two components show a corpus text in full, with the learner's highlights and notes in the text itself. Both draw `Passage`, so a text looks the same on the stage, in the sources sheet and here.

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| Reader | Root, Contents, Text, Jump, Margin | layout: full, beside the stage | Loading, Ready, AtReference | `scroll`, `text` (reading role), Passage (full), `selectable`, `NavLink`, `TextField` (jump to a reference) |
| PassageNote | Root, Text, Save, Remove | none | Editing, Saved | `TextField` (multiline), `signal` (own), ItemMenu |

```ts
Reader(h, {
  key: "reader",
  layout: "full",
  state: ReaderState.AtReference({ ref: "82b" }),
  title: "Meno",
  text: { units, phrases, highlights, notes, onPress: PressedUnit },   // units from splitByStephanus
  hrefOf: (ref) => readerHref("meno", ref),                            // the contents link to each page
  contents: { open, onToggle: ToggledContents },
  jump: { value, error, onUpdate: TypedReference, onSubmit: Jumped }   // "Jump to a reference, e.g. 82b"
})
```

## Skill

Six components show one skill: its level, what the next level needs, how well it is remembered, every check behind it, and a way to correct a grade.

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| LevelLadder | Root, Rung, Current, Next | size: full, compact | none | `Track` (vertical), `Point`, `text`, `signal` (attention on the current rung), MissingEvidence |
| RaiseLevel | Root, Action, Missing, Result | none | Idle, Requesting, Refused (shows Missing), Raised, Stale | `Pressable`, MissingEvidence, `Announce` |
| RetentionCurve | Root, Plot, Target, Now, NextReview, Summary | size: full, spark | Empty, Ready | `Plot` (line, rule, mark), `Time`, `text`, `ScreenReaderOnly` |
| EvidenceList | Root, Check, Outcome, Summary, Void | scope: skill, history | Each check Recorded, Corrected (own), Voided (struck), ConfirmingVoid | DataList, `signal` (agree, conflict, own), `text`, Provenance, `Disclosure`, ItemMenu, ConfirmDialog |
| Misconceptions | Root, Misconception, Status, LastSeen | none | Each Open or Resolved | `stack`, `text`, `signal` (conflict open, agree resolved), `Time`, `Disclosure`, ItemMenu |
| CorrectGrade | Root, Answer, Grade, Outcome, Reason, Save, Undo | form: inline (under a check), sheet (phone) | Idle, Editing, Saving, Corrected (with Undo), Undone, Failed | `overlay`, `ChoiceGroup` (correct, partly, wrong), `TextField` (multiline, optional reason), `Pressable`, `signal` (own), `Announce`, Provenance |

Learners never rate their own recall; the agent grades every check. When a grade looks wrong, the learner opens CorrectGrade from the check's ItemMenu ("Change this grade" or "Remove this grade") in EvidenceList, LevelChange or SessionSummary. The change applies at once, shows as the learner's own (the `own` signal) beside the agent's original, the level is worked out again, and the agent sees the correction in its next session. Anything else goes to the agent by talking to it in a session.

```ts
RaiseLevel(h, { skill: "Recollection", level, state, onRequest: RequestedRaiseLevel, onReload: Reloaded })
// "I know this, raise it". A refusal shows MissingEvidence, the same checklist an agent gets.

RetentionCurve(h, { skill: "Recollection", now, target: 0.9, state: { _tag: "Ready", points, next } })
// says it in words before the chart: "You'll probably recall this today. The next review is Friday."
```

EvidenceList's Outcome uses the signal forms: a correct check carries `agree` (solid ring), a wrong one `conflict` (struck), and a voided check is struck through with its reason in its menu.

## History

One component lists every past session across courses, grouped by day and filtered in the URL. A session is a card: the course, who taught it and for how long, then a row for each skill checked, with how its answers were graded. The row links to the skill's page, which is where a grade can be changed. What counts as a session, and what a filter keeps, is worked out once in `@tutor/core` (`learner/history.ts`).

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| HistoryList | Root, Day, Session, Skill | none | Loading, Empty (filtered or not), Ready | `Time`, `text`, `NavLink`, DataList, Emblem, EvidenceList's GradeBadge, EmptyState |

```ts
FilterBar(h, { key: "filters", label: "Show", filters: [courseFilter, kindFilter], onClear: ClearedFilters })   // kept in the route's search
HistoryList(h, { label: "Your history", state, now, more, onClearFilters: ClearedFilters })
// days as headings, with a card for each session under them
```

Reviews have no screen of their own: DueReviews on Today starts a session focused on them, and the agent grades each answer as it does now.

## Settings

Eight components, one per settings tab, shown through the `Tabs` primitive with the tab kept in the route.

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| Profile | Root, Name, Email, TimeZone | none | Idle, Saving, Saved | `TextField`, StatedGuess (time zone from the device, with Change) |
| ConnectedAgents | Root, Grant, Scopes, LastUsed, Revoke | none | Each grant Active, Revoking, Revoked | DataList, AgentMark, `Facts`, `Time`, `Pressable`, ConfirmDialog |
| Tokens | Root, Create, Secret, Token, Revoke | none | Idle, Creating, ShownOnce, Dismissed | `TextField`, `ChoiceGroup` (read, write), CopyField, DataList, `Facts`, `Time` |
| DataExport | Root, Status, Start, Download | none | Idle, Preparing, Ready (with expiry), Expired, Limited (once an hour) | `text`, `Time`, `Pressable`, `Announce` |
| DeleteAccount | Root, Consequences, Confirm, Scheduled, Undo | none | Idle, Confirming, Scheduled (undo until a date), Undone | ConfirmDialog, StepUpPrompt, `Time`, `Pressable` |
| Nudges | Root, Enabled, When, Channel | none | Off, On | `Switch`, `TimeField`, `ChoiceGroup` (email, push on iOS) |
| Appearance | Root, Theme, Pace, Preview, Motion | none | none | `ChoiceGroup` (light, dark, system), `Slider` (words a minute), Caption (a preview at that pace), StatedGuess (reduced motion follows the device) |
| TutorKey | Root, Field, Saved, Remove | none | None, Saving, Saved, Invalid | `SecretField`, `text`, `Pressable` |

```ts
Tokens(h, { key: "tokens", now, state, name, scope, copied, tokens, confirming, ...handlers })
// a new token shows once: "You won't see this token again." After that, its name and last four.

Appearance(h, { key: "look", theme, wpm, motion, revealed, onTheme, onPace, onMotion })
// the pace slider previews a Caption at that speed
```

## Surface-only components

Five components exist on one surface only. Every other component has, or will have, a full view on the web, iOS and the terminal, since all three are full apps. That includes ArtifactScene, whose blocks each surface draws natively, so the terminal no longer links out to a browser.

| Component | Surface | Parts | States | Primitives |
| --- | --- | --- | --- | --- |
| DueWidget | iOS Home Screen widget | Root, Count, Next | NoneDue, Due | `text` (numeric), Due |
| ShareToCourse | iOS share extension, from Safari or Files | Root, Course, Guess, Add | Idle, Adding, Added, Failed | AddSource's Progress, StatedGuess, `ChoiceGroup` |
| CommandLine | Terminal | Root, Prompt, Suggestion | Closed, Open, Running | `TextField`, `shortcut`, `Kbd` |
| MagicLinkEmail | Email (Cloudflare Email Sending) | Root, Message, Link, Expiry, Footer | none | `stack`, `text`, `NavLink`, `Time` |
| NudgeEmail | Email (Cloudflare Email Sending) | Root, Summary, Reviews, Open, Unsubscribe | none | `stack`, `text`, DueReviews (compact), `NavLink` |

CommandLine runs the same actions as SteerMenu and the session controls from a prompt (`:harder`, `:just-tell-me`, `:progress`), because the terminal is keyboard first. The two emails are rendered on the server from the same tokens, as HTML with inline styles and as plain text, since mail clients ignore most CSS.

The inline MCP App in claude.ai is SessionShell's `inline` layout: a compact Stage, captions and an AnswerBar, plus an "Open fullscreen" link to the same session on our site. It needs no components of its own.

## How a component is written

Two real ones show the pattern: one with no state of its own, and one with a little. Both are in `code/packages/ui/src`, against `effect/ui` in effect 4.2.1 and `@effect/ui-native` 4.2.1.

### One component's files

```text
packages/ui/src/stated-guess/
  stated-guess.logic.ts    options, states, words and the update; no renderer import (a lint rule checks)
  stated-guess.web.ts      the HTML view
  stated-guess.native.ts   the iOS view, exported under the same name
packages/ui/src/{logic,web,native}.ts    the barrels behind @tutor/ui/{logic,web,native}
packages/ui/src/ui.css                   every c- class the web views use
packages/ui/test/                        logic tests, and both views run in HtmlPlay
apps/gallery/src/exhibits/               one exhibit per component, with every state and option
```

### A component with no state: LevelMeter

```ts
// level.logic.ts
export interface LevelMeterOptions {
  /** The skill: "Recollection". */
  readonly skill: string
  readonly level: Level
  /** The level to reach, shown as a notch. */
  readonly target?: Level
  /** `inline` ends a row with "Level 3". `full` adds what the level means. `glyph` is for a map. */
  readonly size?: "inline" | "full" | "glyph"
}

export const levelMeter = ({ level, size = "inline", skill, target }: LevelMeterOptions): MeterOptions => ({
  label: skill,
  value: level,
  max: levelMeanings.length - 1,   // from @tutor/domain, which the tutor's instructions read too
  steps: true,
  size,
  words: size === "full" ? `Level ${level}: ${levelMeanings[level] ?? ""}` : `Level ${level}`,
  ...(target === undefined ? {} : { target })
})

// level.web.ts, and level.native.ts with the native Meter
export const LevelMeter = <M>(h: Html.H<M>, o: LevelMeterOptions) => Meter(h, levelMeter(o))
```

### A component with state: StatedGuess

```ts
// stated-guess.logic.ts: no renderer
export const StatedGuessLogic = Component.define({
  name: "StatedGuess",
  props: StatedGuessProps,                                  // lead, value, readings, error
  model: Schema.Struct({ choosing: Schema.Boolean, before: Schema.NullOr(Schema.String) }),
  message: StatedGuessMessage,                              // PressedChange, PressedCancel, PickedReading, PressedUndo
  events: StatedGuessEvents                                 // Changed { value }
}).logic({
  init: () => ({ choosing: false, before: null }),
  update: {
    PressedChange: ($) => $.evolve({ choosing: true }),
    PressedCancel: ($) => $.evolve({ choosing: false }),
    PickedReading: ($, { value }) =>
      value === $.props.value
        ? $.evolve({ choosing: false })
        : $.set({ choosing: false, before: $.props.value }).emit(StatedGuessEvents.Changed({ value })),
    PressedUndo: ($) =>
      $.model.before === null ? $.model : $.evolve({ before: null }).emit(StatedGuessEvents.Changed({ value: $.model.before }))
  }
})

// stated-guess.web.ts: the view, and only what the web alone needs (where focus goes)
export const StatedGuessComponent = Html.component(StatedGuessLogic).make({ update: { /* focus */ }, view: (h, model) => /* … */ })

export const StatedGuess = <M>(h: Html.H<M>, { key, onChange, ...props }: StatedGuessOptions<M>) =>
  StatedGuessComponent(h, { key, props, onEmit: { Changed: ({ value }) => onChange(value) } })
```

## How logic and views split, as the Effect UI replan settled it

The component logic plan settled these four rules for the web, iOS and the terminal.

1. A component's logic file imports no renderer: only `effect`, Schemas and `UiSchema`. Its options, states, words and messages are shared by every surface. The `logic-has-no-host` lint rule checks it.
2. Each surface has its own view of the same logic, with the same props and events. ArtifactScene is built from a fixed set of blocks that each surface draws natively; in the terminal, charts and diagrams are drawn as text.
3. Primitives split the same way: a contract shared by all surfaces and an implementation per surface. The web and iOS have theirs; a few fields are web only until there's a Swift module for the system's pickers.
4. On the web, the kit gives behaviour to the interactive primitives. The kit takes HTML element builders, so iOS and the terminal need their own controls. The owner chose Effect's own hosts for both, so each surface's views use that host's vocabulary: `@effect/ui-native` 4.2.1 for iOS, in use now, and `@effect/ui-opentui` for the terminal app, when that starts. `effect` itself ships the HTML vocabulary.

## The owner's answers

The owner answered the six open questions on December 16. What each answer changed in this plan:

1. **iOS app: full.** All 22 session components get native views, on Effect's native host.
2. **Terminal app: full.** The terminal gets the full set too, sessions included, drawn in text. (The companion option meant a smaller terminal app that only shows progress while Claude Code tutors in another window; it is no longer in the plan.)
3. **Course editing in the app: yes.** SkillMap's `editing` mode stays, with dragging, adding and splitting skills, and pinning beats.
4. **Public course browsing: yes.** CourseBrowser, CourseCard and ReportCourse ship in the first release.
5. **Self-rating: no.** Learners can change or remove a grade the agent gave (the new CorrectGrade component) and otherwise talk to the agent.
6. **Session pieces: components.** Caption, StatedGuess, ItemMenu, StepDots and AnswerBar each mean something in the tutor and each need options and states, so they are components. What they are built from stays primitive: `Word` and `revealedAt` for timed words, `Node` and `Mark` for the stage, `Pressable`, `ChoiceGroup` and `TextField` for input. The test: a primitive would make sense in any app; a component only makes sense in this one.

## Sources

- The design system: [`DECISIONS.md`](../research/design-system/DECISIONS.md), `code/packages/design-system`, and the approved session boards in `docs/research/design-system/look-and-feel-v2/project/Session.dc.html` and `SessionPhone.dc.html`.
- The components: `code/packages/ui`, and the [component gallery](component-gallery.md).
- [Socratic tutor: interface and corpus design](interface-and-corpus-design.md): stage kinds, answering on the stage, courses, corpora, sharing and the MCP App.
- [Socratic tutor: system design](system-design.md): pages, sign-in, consent, settings, Commands and SKILL.md.
- `effect/ui/kit` in effect 4.2.1, and `docs/research/effect.md` on Effect UI's component model.
- shadcn/ui, for owning components as source, and for the composition patterns the first plan used.
