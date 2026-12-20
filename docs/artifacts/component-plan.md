# Socratic tutor: component plan

Dec 15, 2026

The tutor needs 90 components across the app shell and ten screens, built from the design system's primitives plus 29 new ones. Every component is a set of named parts with a ready-made default, variants declared as data, and a renderer-free logic file shared by its web, iOS and terminal views. The owner's answers of December 16 are folded in: full apps on iOS and in the terminal, course editing in the app, a page for browsing public courses, and correcting a grade instead of rating your own recall. Visual styling is left to the Mobbin research.

## How the layers fit

Four layers, each built only from the one below it. Components and primitives both split into a shared contract and one view per surface, so web, the iOS app and the terminal app show the same thing from the same logic.

1. **Tokens** (`tokens.ts`, unchanged): colour roles, type roles, space, radius, motion. Plain values every surface reads.
2. **Primitives**: building blocks with no tutor meaning, like a stack, a pressable, a signal or a time. Each has a contract (its options as a Schema, and what it means) and an implementation per surface. On the web, the interactive ones take their behaviour from `effect/ui/kit`, as `Pressable` and `TextField` do now.
3. **Components**: pieces that mean something in the tutor, like a level meter, a stated guess or a skill map. Each is a folder with a renderer-free `name.logic.ts` and a view per surface (`name.web.ts`, `name.ios.ts`, `name.tui.ts`). Components take view models and emit events; they never fetch.
4. **Screens**: Today, Session, Course and the rest. A screen composes components and owns the queries and commands.

The web surface also covers the MCP App that shows a beat inline in claude.ai, as a compact variant of the session.

Two things change from the design system as it stands. The session pieces in `primitives/session.ts` (Caption, Guess, Item and ItemActions, StepDots, AskBar) become components, because each now needs parts, variants and states. And the decision that "the system ships no built-up components" (decision 8) stays true for the design-system package: components live in their own package beside it, as owned source in the way shadcn components are, not as a closed library.

## Composition rules

These ten rules apply to every component below. They follow shadcn's patterns (compound parts, `asChild`, `cva` variants, `data-slot`), adapted to Effect UI's builder views and to three surfaces.

1. **Parts, plus a ready-made default.** Every component is a namespace of parts (`LevelMeter.Root`, `LevelMeter.Segments`, `LevelMeter.Label`) and a `Default` that composes them the usual way. Screens use `Default` until they need another arrangement, then compose the parts.
2. **Element in, same element out.** On the web, `Root` and every part take an optional `as` element builder, which is shadcn's `asChild` and what our decorators already do (`stack(h.section, …)`). The logic file names each part's role (button, link, list item, region), so iOS and the terminal pick their own element for it.
3. **Variants are data, declared once.** A component's variants live in its logic file through the new `variants()` primitive, with defaults and compound rules. The web reads them as data attributes; iOS and the terminal look them up in their own style tables. Components never build class strings.
4. **Every part is named.** The new `part()` primitive gives each part a stable name (`data-part="label"` on the web). CSS, tests and the Mobbin styling pass all target parts by name.
5. **Controlled by default.** Props go in and past-tense events come out (`Picked`, `Changed`, `RequestedRemove`), as the kit does. A component keeps a model only for UI state that nothing else needs, such as a menu being open or a draft answer.
6. **States are a tagged union.** Each logic file exports its states (for example `Idle`, `Sending`, `Sent`, `Failed`). Views match on them, and each state listed in this plan becomes a story.
7. **Children are slots.** Parts take children. A render callback is used only for repeated items, such as the rows of a list.
8. **Data in, no fetching.** Components take view models (`SkillView`, `CheckView`) and the screen passes them from its queries. Every data-bound component also has a `Loading` part built on `skeleton`.
9. **The owner's rules are built in, not remembered.** Anything the tutor made from the learner's words is wrapped in `ItemMenu`, so "Why the tutor thinks this" is an action and never a label. The tutor's guesses render as `StatedGuess` with Change. Several values go in `Facts`, never joined by a separator (decision 14). What the learner adds lands in the thing it's about, drawn with the `own` signal, never in a separate transcript. One primary action per view.
10. **Accessible by construction.** Behaviour comes from the kit on the web and from native controls on iOS; every signal carries words for screen readers (`describeSignal`); every live change goes through `Announce`.

## Primitives

The plan keeps six primitive modules as they are or with small changes (five primitives change), moves the session module to components, and adds 29 primitives: 19 general ones and 10 field primitives over the kit. Each general one is here because at least two components below need it; each field primitive wraps a kit control that a component needs.

### Built so far (2026-12-19)

In `code/packages/design-system`, on web and iOS unless noted, each with an exhibit in the gallery:

- **General:** Icon, Time, Meter, Facts, StepList, Notice, Band, Command, Kbd, Skeleton, Disclosure, NavLink, Tabs, Scroll, Announce, and `shortcuts` (web only).
- **Fields:** ChoiceGroup, Switch, Checkbox, SecretField and CodeField. SelectField, DateField, TimeField, Slider and FileDrop are web only until there's a Swift module for the system's pickers.
- **Overlays:** Dialog, Sheet, Peek, Menu and Toast. The plan's `overlay` became these five.
- **Charts and graph:** LinePlot, BarPlot and Graph. The plan's `Plot` became the first two, and `Edge` is part of `Graph`.

Moved to the components stage, where their first use will shape them: `selectable` (Passage), `draggable` and `dropTarget` (ArgumentMap), editing a `CodeLine` (CodeWalk), and `variants` and `part` (the first component that needs them; none has yet). `Embed` isn't needed, because pictures in a session are our own drawings (decision 32). Where this list and the tables below differ, decisions 26 and 28 in `DECISIONS.md` say why.

### What stays and what changes

| Module | Primitives today | Change |
| --- | --- | --- |
| layout | `stack`, `row`, `grid`, `box`, `grow`, `Divider`, `Spacer` | Unchanged. The contract maps the space scale to points on iOS and to cells in the terminal. |
| text | `text`, `Text`, `Span`, `Heading`, `ScreenReaderOnly` | Unchanged. |
| action | `Pressable`, `TextField` | `Pressable` takes `as` (so a link can look like a button) and an icon-only form with a required label. `TextField` takes `kind` (text, email, url, search) and `multiline`. |
| signal | `signal`, `Mark`, `describeSignal`, `hasSignal` | Unchanged. Gains a terminal form for each signal (see the surface table). |
| stage | `Scene`, `SceneBar`, `SceneBody`, `Node`, `Join`, `Track`, `Point`, `Code`, `CodeLine`, `Token` | `Scene` takes `size` (full, compact) for previews and the inline MCP App. `Node` can be dragged. `CodeLine` can be edited. |
| clock | `Word`, `wordState`, `revealedAt` | Unchanged. |
| session | `Caption`, `Guess`, `Item`, `ItemActions`, `StepDots`, `AskBar` | Moves to components as `Caption`, `StatedGuess`, `ItemMenu`, `StepDots` and `AnswerBar`. |

### New general primitives

| Primitive | What it does | Needed by | Web build |
| --- | --- | --- | --- |
| `variants` | Declares a component's variants, defaults and compound rules once; returns data attributes on the web and a style key elsewhere | Every component with a variant | Pure function |
| `part` | Names a part so styles, tests and per-surface views can find it | Every component | `data-part` attribute |
| `Icon` | One small fixed set of icons, sized to the text role, hidden from screen readers unless labelled | ItemMenu, Nav, AgentMark, MissingEvidence, CopyField | Inline SVG |
| `Time` | A date or time in the learner's zone: relative ("in 3 days"), day ("Friday"), date or clock, with the exact time for screen readers | Due, Provenance, EvidenceList, DataExport, RetentionCurve | `<time datetime>` |
| `overlay` | The surface of anything that floats: popover, dialog, sheet, toast; elevation, scrim and motion | WhyPanel, Citation, ConfirmDialog, SourcesSheet, Notice | Kit Popover, Dialog, Drawer and Toast |
| `Meter` | A value against a range, continuous or in steps, with its words for screen readers | LevelMeter, CourseProgress, AddSource | Kit Meter and Progress |
| `Plot` | Small chart parts: frame with scales, line, area, cells, rule and a labelled mark | RetentionCurve, ReviewForecast | `h.svg` paths |
| `Edge` and `graph` | Connects any two stage nodes, and lays out a small directed graph | ArgumentMap, SkillMap | SVG paths over a layered layout |
| `selectable` | Lets the learner select a span of text as an answer and reports it by reference | Passage, Reader, PassageNote | Selection ranges mapped to reference units |
| `draggable` and `dropTarget` | Drag a node to a place or into an order, with a keyboard pick-up and put-down | ArgumentMap, DiagramScene, SkillMap editing | Pointer events plus kit SortableList |
| `shortcut` and `Kbd` | Declares key bindings in logic so every surface binds the same keys, and shows a key | SessionShell, StepDots, KeyHints, AnswerBar, CommandLine | `HtmlKeyboard` |
| `Announce` | Says a change to screen readers, politely or at once | AnswerBar, LevelChange, Notice, Caption | `aria-live` region |
| `skeleton` | A placeholder in the shape of what's loading | The `Loading` part of every data-bound component | CSS block |
| `scroll` | A scroll area, and a virtual list for long lists | DataList, HistoryList, Reader | Kit ScrollArea and VirtualList |
| `NavLink` | A link to a typed route, marked when current | Nav, CourseCard, SkillMap, DueReviews | `<a>` over `Router` |
| `Facts` and `Fact` | Labelled values, each in its own place, so values are never joined by a separator | SourceList, ConnectedAgents, Tokens, CourseCard, SessionSummary | Description list |
| `Tabs` | Switches between views that share a place | Settings, the Course screen | Kit Tabs |
| `Disclosure` | Shows more in place | Misconceptions, EvidenceList, WhyPanel on a phone | Kit Collapsible |

### New field primitives

All ten wrap kit components the way `TextField` does: a label always present, errors under the field, the same options contract on every surface.

| Primitive | Kit component | Needed by |
| --- | --- | --- |
| `ChoiceGroup` | RadioGroup, or ToggleGroup when segmented | StatedGuess choices, ConfidencePicker, ShareCourse, Appearance, Tokens |
| `Switch` | Switch | Nudges |
| `Checkbox` | Checkbox | ShareCourse rights answer |
| `SelectField` | Select | FilterBar |
| `FileDrop` | FileDrop | AddSource |
| `SecretField` | Input over `Schema.Redacted`; starts empty, shows only the last four once saved | TutorKey |
| `DateField` | DateField | AgeGate |
| `TimeField` | TimeField | Nudges |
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

In `code/packages/ui`, on web and iOS, each with an exhibit in the gallery:

- **Session:** Caption, StatedGuess, ItemMenu, StepDots and AnswerBar.
- **Every screen:** PageHeader, Section, EmptyState, ErrorState, DataList, LevelMeter, MissingEvidence, Due, Provenance, Citation, WhyPanel and ConfirmDialog.
- **Today:** TodayScreen, AgentActivity with LiveDot, and ConnectAgent. The web app's page and the gallery draw the same TodayScreen.

Each is one function that takes options, which is the `Default` of rule 1. The parts in the tables below are added when a screen needs another arrangement. Decision 29 in `DECISIONS.md` has the reasons and the other differences.

Not built, and why:

- **CopyField** is the `Command` primitive, and **Notice** is `Notice`, `Band` and `Toast`.
- **AgentMark** is a name in `agentNames`. A badge can come if a name alone turns out to be hard to spot.
- **DueReviews** and **CourseProgress** are parts of TodayScreen, since nothing else shows them yet. **ReviewForecast** isn't on Today as agreed (decision 33). **StartCourse** waits for a way to make a course without an agent.
- **FilterBar** waits for History, **StepUpPrompt** for Settings, and **KeyHints** for the session's own frame. Each has one user so far.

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
| FilterBar | Root, Filter, Clear | layout: row, sheet (phone) | None active, Active | `row` (wrap), `SelectField`, `ChoiceGroup`, `Pressable` (bare) |
| DataList | Root, Row, Group, Empty, Loading, More | density: comfortable, compact; virtual: on, off | Loading, Empty, Ready, LoadingMore | `scroll`, `stack`, `Divider`, `skeleton` |
| KeyHints | Root, Hint | form: inline, footer (terminal), sheet (help) | none | `shortcut`, `Kbd`, `text` (muted) |
| CopyField | Root, Value, Copy | value: code, link | Idle, Copied | `text` (code role), `Pressable`, `Icon`, `Announce` |
| MissingEvidence | Root, Requirement, Mark | layout: list, inline | Each requirement Met or Unmet | `stack`, `Icon`, `text`, `signal` (agree when met) |

```ts
// Sketches, web views. Every component also has Default(h, props).
PageHeader.Root(h).children(
  PageHeader.Back(h, { to: AppRoute.Course({ courseId }) }),
  PageHeader.Title(h).children("Meno's paradox"),
  PageHeader.Actions(h).children(Pressable(h, { emphasis: "primary", onPress: Start }).children("Start session")))

StatedGuess.Root(h, { state, placement: "inline", onEmit: GotGuessEvent }).children(
  StatedGuess.Text(h).children("I read your example as half knowing."),
  StatedGuess.Change(h),            // shows Choices in place, emits Changed { value }
  StatedGuess.Choices(h, { choices }))

ItemMenu.Root(h, { key: node.id, label: `Actions for ${node.text}`, actions: "tutorMade", onEmit: GotItemEvent })
  .children(Node(h, { signal: node.signal }).children(node.text), ItemMenu.Trigger(h))

Provenance.Root(h).children(Provenance.Author(h, { agent: "claude-code" }), Provenance.Time(h, { at }))
// renders "Claude Code" and "3 days ago" in their own places, never joined by a separator

LevelMeter.Default(h, { level: 3, size: "small" })   // label reads "Level 3: uses it unaided"
Due.Default(h, { due: { _tag: "Today" } })
Citation.Root(h, { ref: "Meno 82b", onOpen: OpenedCitation }).children(Citation.Peek(h, { passage }))
ConfirmDialog.Default(h, { open, title: "Void this check?", body: "The level is worked out again without it.", confirm: "Void check", weight: "destructive", onEmit })
DataList.Root(h, { virtual: true }).children(rows.map((r) => DataList.Row(h, { key: r.id }).children(CheckRow(h, r))))
KeyHints.Root(h, { keys: sessionKeys })            // "Space replays", "Arrow keys step"
CopyField.Default(h, { value: token, kind: "code" })
MissingEvidence.Default(h, { requirements })       // "A correct check on a later day"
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
AppShell.Root(h, { layout: "web" }).children(
  AppShell.Nav(h).children(Nav.Root(h).children(
    Nav.Item(h, { to: AppRoute.Today(), icon: "today" }).children("Today", Nav.Count(h, { count: due })),
    Nav.Item(h, { to: AppRoute.Courses(), icon: "courses" }).children("Courses"))),
  AppShell.Main(h).children(page),
  AppShell.Status(h).children(LiveStatus.Default(h, { state })))
```

Nav.Count shows the number of due reviews in its own place beside the label, not in the label's text.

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
ConsentScreen.Root(h, { request: "connect", onEmit }).children(
  ConsentScreen.Client(h, { host: "claude.ai" }),          // the host of the client_id URL, never the self-asserted name
  ConsentScreen.Redirect(h, { host: "claude.ai" }),
  ConsentScreen.Scopes(h, { scopes: ["tutor:read", "tutor:write"] }),  // in plain words: "See your courses and levels"
  ConsentScreen.Warning(h, { kind: "loopback" }),           // only for a local app
  row(h.div, { gap: 3 }).children(ConsentScreen.Deny(h), ConsentScreen.Approve(h)))

DeviceCode.Default(h, { side: "show", code: "WDJB-MJHT", address: "tutor.example/device", state })
```

The age gate asks for the learner's own date of birth; the learner types it, and the app never fills it.

## First run

Two components take a new learner from nothing to a first session, stating guesses rather than asking.

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| StartCourse | Root, Prompt, Guess, Shared, Start | source: blank, fromSharedLink | Empty, Guessed, Creating, Failed | `stack`, `TextField`, StatedGuess, CourseCard, `Pressable` (primary) |
| ConnectAgent | Root, Option, Steps, Status | agent: claudeCode, claudeAi, hostedHere | Waiting, Connected | `stack`, `ChoiceGroup`, CopyField, AgentMark, `Announce` |

```ts
StartCourse.Root(h, { state, onEmit }).children(
  StartCourse.Prompt(h),                    // "What do you want to learn?"
  StartCourse.Guess(h).children(StatedGuess.Default(h, {
    text: "I'll use the Perseus edition of the Meno and start with a short placement." })),
  StartCourse.Start(h))

ConnectAgent.Root(h, { agent: "claudeCode", state }).children(
  ConnectAgent.Steps(h).children(CopyField.Default(h, { value: "claude mcp add --transport http tutor https://mcp.tutor.example/mcp", kind: "code" })),
  ConnectAgent.Status(h))                  // turns to Connected when the first tool call arrives on the live stream
```

The diagnostic placement itself runs in the session, with SkillMap in its `placing` state.

## Today

Four components plus SessionSummary (from the session section) make the home screen: what's due, what's in progress, and what an agent is doing right now.

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| DueReviews | Root, Summary, List, Item, Start | size: full, compact (widget and terminal) | Loading, NoneDue, Due, Overdue | `stack`, `text`, DataList, Due, LevelMeter, `Pressable` (primary), `NavLink` |
| CourseProgress | Root, Title, NextSkill, Progress, Resume | layout: row, tile | InProgress, AwaitingRetentionCheck, Mastered | `box`, `stack`, `Meter`, `text`, `Pressable`, `NavLink` |
| AgentActivity | Root, Agent, Course, Watch | none | Active, Idle | `row`, AgentMark, `text`, `NavLink`, `Announce` |
| ReviewForecast | Root, Plot, DayLabel, Table | span: twoWeeks, month | Empty, Ready | `Plot` (cells), `Time`, `text`, `ScreenReaderOnly` (the same numbers as a table) |

```ts
DueReviews.Root(h, { reviews, onEmit }).children(
  DueReviews.Summary(h),                    // "4 reviews are due now, the oldest since Monday."
  DueReviews.List(h).children(reviews.map((r) => DueReviews.Item(h, { key: r.skillId, review: r }))),
  DueReviews.Start(h))                      // the one primary action on Today

AgentActivity.Default(h, { agent: "claude-code", course: "Meno's paradox" })
// "Claude Code is tutoring Meno's paradox now", with Watch opening the session page to follow along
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
| DiagramScene | Root, Board, Outline | none | Loading, Ready, CheckFailed | effect-diagram's Board, `signal` (as its theme), `draggable` |
| ArtifactScene | Root, Block, Loading, Failed | size: inline, full | Loading, Ready, Answered, Failed | Each block drawn with the surface's own component (Passage, ChoiceAnswer, `Plot`, CodeWalk and others), `skeleton`, `Announce` |

On the terminal, ArgumentMap draws as an indented tree, Passage as reflowed text with its marks, DiagramScene as its outline, and ArtifactScene draws its blocks with terminal components, charts and diagrams as text.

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

AnswerBar's Selection part shows what the learner pressed on the stage, so an answer like "this premise, because…" goes as one: the pressed node and the typed reason together.

```ts
// The approved session screen, web view
SessionShell.Root(h, { layout: "desktop", state, keys: sessionKeys }).children(
  SessionShell.Bar(h).children(SessionBar.Root(h).children(
    SessionBar.Title(h).children("Meno's paradox"),
    SessionBar.Source(h).children(Citation.Default(h, { ref: "Meno 80d-e", form: "chip" })),
    SessionBar.Steer(h).children(SteerMenu.Default(h, { onEmit: GotSteer })),
    SessionBar.End(h))),
  SessionShell.Stage(h).children(
    Stage.Root(h, { kind: "argumentMap", focusing: true }).children(
      ArgumentMap.Default(h, { map, answering: true, onEmit: GotMapEvent }),   // own nodes carry ItemMenu
      StatedGuess.Default(h, { text: "I read your example as half knowing.", state: guess }))),
  SessionShell.Captions(h).children(
    Caption.Root(h, { voice: "said", revealed }).children(beat.words),         // phrases light matching nodes
    Caption.Root(h, { voice: "ask" }).children("Which premise would Meno try to defend now?")),
  SessionShell.Answer(h).children(AnswerBar.Default(h, { selection, value, onEmit: GotAnswerEvent })),
  SessionShell.Dots(h).children(StepDots.Default(h, { count: 5, current: 4, onStep: Replayed })),
  SessionShell.Hints(h).children(KeyHints.Root(h, { keys: sessionKeys })))
```

## Course and corpus

Ten components cover a course: its skill map, its sources, saved beats, sharing and versions, and finding public courses.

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
SkillMap.Root(h, { layout: "graph", mode: "view", map, onEmit: GotMapEvent }).children(
  map.skills.map((s) => SkillMap.Node(h, { key: s.id, skill: s }).children(   // name, LevelMeter, Due
    LevelMeter.Default(h, { level: s.level, size: "small" }), Due.Default(h, { due: s.due }))),
  map.edges.map((e) => SkillMap.Edge(h, { key: e.id, from: e.from, to: e.to })))

AddSource.Root(h, { state, onEmit }).children(
  AddSource.Input(h, { input: "search" }),          // "Plato's Meno"
  AddSource.Guess(h).children(StatedGuess.Default(h, { text: "I'll add the Perseus Greek text with Lamb's translation." })),
  AddSource.Progress(h))                            // Taking it in, Splitting by Stephanus page, Indexing, Ready

SourceList.Source(h, { source }).children(Facts.Root(h).children(
  Fact(h, { label: "Edition" }).children("Perseus"),
  Fact(h, { label: "Translator" }).children("W. R. M. Lamb"),
  Fact(h, { label: "Licence" }).children("CC BY-SA")))
```

The learner's own changes to a course's map (a skill split, a skill added) draw as `own` nodes on the same map, not in a separate list.

## Reader

Two components show a corpus text in full, with the learner's highlights and notes in the text itself.

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| Reader | Root, Contents, Text, Jump, Margin | layout: full, beside the stage | Loading, Ready, AtReference | `scroll`, `text` (reading role), Passage (full), `selectable`, `NavLink`, `TextField` (jump to a reference) |
| PassageNote | Root, Text, Save, Remove | none | Editing, Saved | `TextField` (multiline), `signal` (own), ItemMenu |

```ts
Reader.Root(h, { work, at: "Meno 82b" }).children(
  Reader.Contents(h),                       // Stephanus pages
  Reader.Jump(h),                           // type "85c" to go there
  Reader.Text(h).children(Passage.Default(h, { extent: "full", units, highlights, onEmit: GotSelection })))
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

Learners never rate their own recall; the agent grades every check. When a grade looks wrong, the learner opens CorrectGrade from the check's ItemMenu ("Change this grade" or "Remove this grade") in EvidenceList, LevelChange or SessionSummary. My guess: the change applies at once, shows as the learner's own (the `own` signal) beside the agent's original, the level is worked out again, and the agent sees the correction in its next session. Anything else goes to the agent by talking to it in a session.

```ts
RaiseLevel.Root(h, { state, onEmit }).children(
  RaiseLevel.Action(h).children("I know this, raise it"),
  RaiseLevel.Missing(h).children(MissingEvidence.Default(h, { requirements })))  // the same checklist an agent gets

RetentionCurve.Root(h, { card, now }).children(
  RetentionCurve.Plot(h), RetentionCurve.Target(h, { retention: 0.9 }), RetentionCurve.Now(h), RetentionCurve.NextReview(h),
  RetentionCurve.Summary(h))                // "You'll probably recall this today. The next review is Friday."
```

EvidenceList's Outcome uses the signal forms: a correct check carries `agree` (solid ring), a wrong one `conflict` (struck), and a voided check is struck through with its reason in its menu.

## History

One component lists every check and session across courses, grouped by day and filtered in the URL. It reuses EvidenceList's Check part, SessionSummary's short size and FilterBar.

| Component | Parts | Variants | States | Primitives |
| --- | --- | --- | --- | --- |
| HistoryList | Root, Day, Check, Session, Replay | none | Loading, Empty, Ready, LoadingMore | `scroll` (virtual list), `Time`, `text`, DataList, EvidenceList's Check, SessionSummary (short) |

```ts
FilterBar.Default(h, { filters: [courseFilter, kindFilter], onEmit: ChangedFilters })   // kept in the route's search
HistoryList.Root(h, { days, onEmit }).children(days.map((d) => HistoryList.Day(h, { key: d.date, day: d })))
// HistoryList.Replay opens the session in its Replaying state on the beat it names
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
Tokens.Root(h, { state, onEmit }).children(
  Tokens.Create(h),                         // name and scope
  state._tag === "ShownOnce" ? Tokens.Secret(h).children(
    CopyField.Default(h, { value: state.secret, kind: "code" }),
    Text(h, { tone: "quiet" }).children("You won't see this token again.")) : null,
  tokens.map((t) => Tokens.Token(h, { key: t.id, token: t })))   // name, last four, created and last used as Facts

Appearance.Pace(h).children(Slider(h, { label: "Reading pace", min: 150, max: 400, step: 25, value: wpm, onUpdate: ChangedPace }))
Appearance.Preview(h).children(Caption.Root(h, { voice: "said", wpm }).children("You either know what you seek or you don't."))
```

## Surface-only components

Five components exist on one surface only. Every other component has a full view on web, iOS and the terminal, since all three are full apps. That includes ArtifactScene, whose blocks each surface draws natively, so the terminal no longer links out to a browser.

| Component | Surface | Parts | States | Primitives |
| --- | --- | --- | --- | --- |
| DueWidget | iOS Home Screen widget | Root, Count, Next | NoneDue, Due | `text` (numeric), Due |
| ShareToCourse | iOS share extension, from Safari or Files | Root, Course, Guess, Add | Idle, Adding, Added, Failed | AddSource's Progress, StatedGuess, `ChoiceGroup` |
| CommandLine | Terminal | Root, Prompt, Suggestion | Closed, Open, Running | `TextField`, `shortcut`, `Kbd` |
| MagicLinkEmail | Email (sent through Resend) | Root, Message, Link, Expiry, Footer | none | `stack`, `text`, `Pressable` (as a link), `Time` |
| NudgeEmail | Email | Root, Summary, Reviews, Open, Unsubscribe | none | `stack`, `text`, DueReviews (compact), `NavLink` |

CommandLine runs the same actions as SteerMenu and the session controls from a prompt (`:harder`, `:just-tell-me`, `:progress`), because the terminal is keyboard first. The two emails are rendered on the server from the same tokens and primitives, with inline styles, since mail clients ignore most CSS.

The inline MCP App in claude.ai is SessionShell's `inline` layout: a compact Stage, captions and an AnswerBar, plus an "Open fullscreen" link to the same session on our site. It needs no components of its own.

## Composition API sketches

Three sketches show the pattern end to end: one component's files, a stateless component with variants, and a stateful one with a logic file and two surface views. They are sketches against `effect/ui` in effect 4.2.0 and are not type-checked; the Effect UI replan settles the exact logic and view interfaces.

### One component's files

```text
packages/ui/src/level-meter/
  level-meter.logic.ts    Schemas for props and events, parts, variants, states, pure derivations; no renderer import
  level-meter.web.ts      Html view: parts as functions of h
  level-meter.ios.ts      native view of the same parts
  level-meter.tui.ts      terminal view of the same parts
  level-meter.story.ts    one story per state, run against the logic
```

### The two new primitives every component uses

```ts
// primitives/variants.ts: cva, with data attributes instead of class strings
export const variants = <const V extends Record<string, ReadonlyArray<string>>>(spec: {
  readonly variants: V
  readonly defaults: { readonly [K in keyof V]: V[K][number] }
  readonly compound?: ReadonlyArray<{ readonly when: Partial<{ readonly [K in keyof V]: V[K][number] }>; readonly key: string }>
}) => (picked: Partial<{ readonly [K in keyof V]: V[K][number] }> = {}) => resolve(spec, picked)
// resolve gives { size: "small", label: "shown" }; the web view spreads it as data-size, data-label;
// iOS and the terminal look the same object up in their style tables

// primitives/part.ts: shadcn's data-slot
export const part = decoratorWith<string>((el, name) => el.attr("data-part", name))
```

### A stateless component: LevelMeter

```ts
// level-meter.logic.ts
export const LevelMeterProps = Schema.Struct({ level: Level, size: Schema.optional(Size), label: Schema.optional(LabelMode) })
export const levelMeterVariants = variants({
  variants: { size: ["small", "regular"], label: ["shown", "hidden"] },
  defaults: { size: "regular", label: "shown" }
})
export const levelMeterParts = { root: "meter", segments: "presentation", label: "text" } as const   // role per part
export const levelWords = (level: Level): string => levelMeanings[level]   // from @tutor/domain, which the tutor's instructions read too
export const levelLabel = (level: Level) => `Level ${level}: ${levelWords(level)}`

// level-meter.web.ts
export const LevelMeter = {
  Root: <M>(h: Html.H<M>, o: LevelMeterProps & { readonly as?: El }) =>
    part(Meter(h, { as: o.as, value: o.level, max: 5, steps: 6, label: levelLabel(o.level) }), "root")
      .attrs(levelMeterVariants({ size: o.size, label: o.label })),
  Segments: <M>(h: Html.H<M>) => part(h.span, "segments").attr("aria-hidden", "true"),
  Label: <M>(h: Html.H<M>, o: { readonly level: Level }) => part(Span(h, { role: "label", tone: "quiet" }), "label").children(levelLabel(o.level)),
  Default: <M>(h: Html.H<M>, o: LevelMeterProps) =>
    LevelMeter.Root(h, o).children(LevelMeter.Segments(h), o.label === "hidden" ? null : LevelMeter.Label(h, o))
}

// level-meter.tui.ts: same parts, drawn as "▰▰▰▱▱ Level 3: uses it unaided"
```

### A stateful component: StatedGuess

```ts
// stated-guess.logic.ts: renderer-free
export const StatedGuessState = UiSchema.TaggedEnum({
  Stated: {}, Choosing: {}, Changed: { previous: Schema.String }, Settled: {}
})
export const StatedGuessMessage = UiSchema.TaggedEnum({
  PressedChange: {}, PickedChoice: { value: Schema.String }, PressedUndo: {}, TimedOut: {}
})
export const StatedGuessEvents = UiSchema.TaggedEnum({ Changed: { value: Schema.String } })
export const statedGuessVariants = variants({ variants: { placement: ["inline", "block"] }, defaults: { placement: "inline" } })

export const StatedGuessLogic = UiComponent.logic({          // name and shape are the Effect UI replan's call
  props: Schema.Struct({ text: Schema.String, value: Schema.String, choices: Schema.Array(Choice) }),
  model: Schema.Struct({ state: StatedGuessState }),
  message: StatedGuessMessage,
  events: StatedGuessEvents,
  init: () => ({ state: StatedGuessState.Stated() }),
  update: {
    PressedChange: ($) => $.evolve({ state: StatedGuessState.Choosing() }),
    PickedChoice: ($, { value }) =>
      $.evolve({ state: StatedGuessState.Changed({ previous: $.props.value }) }).emit(StatedGuessEvents.Changed({ value })),
    PressedUndo: ($) => $.model.state._tag === "Changed"
      ? $.evolve({ state: StatedGuessState.Settled() }).emit(StatedGuessEvents.Changed({ value: $.model.state.previous }))
      : $,
    TimedOut: ($) => $.evolve({ state: StatedGuessState.Settled() })
  }
})

// stated-guess.web.ts: parts read the logic's model; Choices uses ChoiceGroup in place
export const StatedGuess = StatedGuessLogic.view("web", (h, model, props) => ({
  Root: () => part(text(h.p, { role: "body" }), "root").attrs(statedGuessVariants({ placement: props.placement })),
  Text: () => part(h.span, "text").children(props.text),
  Change: () => part(Pressable(h, { emphasis: "bare", size: "small", onPress: StatedGuessMessage.PressedChange() }), "change").children("Change"),
  Choices: () => model.state._tag === "Choosing"
    ? part(ChoiceGroup(h, { label: props.text, value: props.value, choices: props.choices, onPick: (value) => StatedGuessMessage.PickedChoice({ value }) }), "choices")
    : null,
  Undo: () => model.state._tag === "Changed"
    ? part(Pressable(h, { emphasis: "bare", size: "small", onPress: StatedGuessMessage.PressedUndo() }), "undo").children("Undo")
    : null
}))

// stated-guess.tui.ts: the same logic; Change is bound to "c", Choices is a numbered list picked with 1 to 9
```

## How logic and views split, as the Effect UI replan settled it

The Effect UI replan is finished, and its component logic plan settles these four rules for web, iOS and the terminal.

1. A component's logic file imports no renderer: only `effect`, Schemas and `UiSchema`. Its props, events, states, parts and variants are shared by every surface.
2. Each surface has its own view of the same logic, with the same props and events. ArtifactScene is built from a fixed set of blocks that each surface draws natively; in the terminal, charts and diagrams are drawn as text.
3. Primitives split the same way: a contract shared by all surfaces and an implementation per surface. The 19 general primitives and 10 field primitives above need all three.
4. On the web, the kit gives behaviour to the interactive primitives. The kit takes HTML element builders, so iOS and the terminal need their own controls. The owner chose Effect's own hosts for both: the native host for iOS (named `@effect/ui-native` in the earlier research) and the terminal host for the terminal app (named `@effect/ui-opentui` there), so each surface's views use that host's vocabulary. `effect` 4.2.0 on npm ships only the HTML vocabulary.

## The owner's answers

The owner answered the six open questions on December 16. What each answer changed in this plan:

1. **iOS app: full.** All 22 session components get native views, on Effect's native host.
2. **Terminal app: full.** The terminal gets the full set too, sessions included, drawn in text. (The companion option meant a smaller terminal app that only shows progress while Claude Code tutors in another window; it is no longer in the plan.)
3. **Course editing in the app: yes.** SkillMap's `editing` mode stays, with dragging, adding and splitting skills, and pinning beats.
4. **Public course browsing: yes.** CourseBrowser, CourseCard and ReportCourse ship in the first release.
5. **Self-rating: no.** Learners can change or remove a grade the agent gave (the new CorrectGrade component) and otherwise talk to the agent.
6. **Session pieces: components.** Caption, StatedGuess, ItemMenu, StepDots and AnswerBar each mean something in the tutor and each need parts, variants and states, so they are components. What they are built from stays primitive: `Word` and `revealedAt` for timed words, `Node` and `Mark` for the stage, `Pressable`, `ChoiceGroup` and `TextField` for input. The test: a primitive would make sense in any app; a component only makes sense in this one.

## Sources

- Design system v0.3 in this project's files: `research/design-system/DECISIONS.md`, `src/primitives/*.ts`, `src/tokens.ts`, and the approved session boards in `look-and-feel-v2/project/Session.dc.html` and `SessionPhone.dc.html`.
- [Socratic tutor: interface and corpus design](interface-and-corpus-design.md): stage kinds, answering on the stage, courses, corpora, sharing and the MCP App.
- [Socratic tutor: system design](system-design.md), read from its snapshot at revision 23 in `research/api-ceremony/sources/`: pages, sign-in, consent, settings, Commands and SKILL.md.
- The `effect/ui/kit` export index for effect 4.2.0 in `research/api-ceremony/view/effect.md`, and `research/effect.md` on Effect UI's component model.
- Earlier component ideas in `research/design-system/v0.1/src/`.
- shadcn/ui, for the composition patterns: compound parts, `asChild`, `cva` variants and `data-slot`.
