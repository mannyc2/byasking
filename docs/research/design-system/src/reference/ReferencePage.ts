/**
 * The living reference: every token and primitive, drawn by the primitives
 * themselves. Rendered on the server (`render.ts`) and hydrated in the
 * browser (`client.ts`), so the composed scene at the end works: step
 * through it, and press a premise on the last step.
 */
import { Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { contrast, contrastPairs } from "../contrast.ts"
import {
  AskBar,
  box,
  Caption,
  Code,
  CodeLine,
  Divider,
  grid,
  Guess,
  Heading,
  Item,
  ItemActions,
  Join,
  type Link,
  Mark,
  Node,
  Point,
  Pressable,
  Row,
  row,
  Scene,
  SceneBar,
  SceneBody,
  type Signal,
  signal,
  signalMeaning,
  Span,
  Stack,
  stack,
  type State,
  StepDots,
  Text,
  text,
  TextField,
  Token,
  type TokenKind,
  Track,
  Word,
  wordState
} from "../primitives/index.ts"
import { motion, radius, space, type Theme, themes, type } from "../tokens.ts"

// ---------------------------------------------------------------------------
// The composed scene (Meno 80d-e)

interface Premise {
  readonly id: string
  readonly label: string
}
const premises: ReadonlyArray<Premise> = [
  { id: "p1", label: "You either know what you seek or you don’t." },
  { id: "p2", label: "If you know it, you needn’t inquire." },
  { id: "p3", label: "If you don’t, you can’t recognise it when you find it." }
]
const conclusion = "So inquiry is impossible."

type Phrase = string | { readonly text: string; readonly signal: Signal }
interface Step {
  readonly says: ReadonlyArray<Phrase>
  readonly nodes: Readonly<Record<string, Signal>>
  readonly halfKnowing: Signal | null
  readonly conclusion: Signal | undefined
}
const steps: ReadonlyArray<Step> = [
  { says: ["Meno says inquiry is impossible. Here is his argument."], nodes: {}, halfKnowing: null, conclusion: undefined },
  {
    says: ["It rests on ", { text: "the first premise", signal: { link: "link1" } }, ": you either know a thing or you don’t."],
    nodes: { p1: { link: "link1" } },
    halfKnowing: null,
    conclusion: undefined
  },
  {
    says: ["Your tip-of-the-tongue example is a case of ", { text: "half knowing", signal: { link: "link2" } }, "."],
    nodes: { p1: { link: "link1" } },
    halfKnowing: { link: "link2" },
    conclusion: undefined
  },
  {
    says: [
      "If half knowing is possible, ",
      { text: "the first premise is false", signal: { link: "link1", state: "conflict" } },
      ", and ",
      { text: "the conclusion", signal: { state: "attention" } },
      " no longer follows."
    ],
    nodes: { p1: { link: "link1", state: "conflict" } },
    halfKnowing: { link: "link2" },
    conclusion: { state: "attention" }
  },
  {
    says: ["Which premise would Meno try to defend now? Press it."],
    nodes: { p1: { link: "link1", state: "conflict" } },
    halfKnowing: { link: "link2" },
    conclusion: undefined
  }
]
const lastStep = steps.length - 1

const codeLines: ReadonlyArray<ReadonlyArray<readonly [TokenKind, string]>> = [
  [["keyword", "const"], ["plain", " "], ["name", "program"], ["plain", " = Effect.gen("], ["keyword", "function*"], ["plain", " () {"]],
  [["plain", "  "], ["keyword", "const"], ["plain", " learner = "], ["keyword", "yield*"], ["plain", " Learner"]],
  [["plain", "  "], ["keyword", "const"], ["plain", " due = "], ["keyword", "yield*"], ["plain", " learner.due("], ["string", "\"today\""], ["plain", ")"]],
  [["plain", "  "], ["keyword", "return"], ["plain", " due.length  "], ["comment", "// a number, not an Effect"]],
  [["plain", "})"]]
]
const codeSignals: ReadonlyArray<Readonly<Record<number, Signal>>> = [{}, { 1: { link: "link1" } }, { 1: { link: "link1" }, 2: { link: "link2" } }]

// ---------------------------------------------------------------------------
// The component

export const ReferenceMessage = UiSchema.TaggedEnum({
  ToggledTheme: {},
  SteppedBack: {},
  SteppedForward: {},
  PressedPremise: { id: Schema.String },
  SteppedCode: {},
  UpdatedNote: { value: Schema.String },
  ToggledDemo: {},
  SessionStepped: { index: Schema.Number },
  SessionPressedPremise: { id: Schema.String },
  SessionUpdatedDraft: { value: Schema.String },
  SessionSubmitted: {},
  SessionOpenedMenu: { item: Schema.String },
  SessionClosedMenu: {},
  SessionPicked: { item: Schema.String, value: Schema.String },
  SessionChanging: {},
  SessionChose: { reading: Schema.Literals(["half", "knowing", "not"]) },
  SessionUndid: {}
})
type Msg = typeof ReferenceMessage.Type

const Model = Schema.Struct({
  theme: Schema.Literals(["light", "dark"]),
  step: Schema.Number,
  pressed: Schema.NullOr(Schema.String),
  codeStep: Schema.Number,
  note: Schema.String,
  demoOn: Schema.Boolean,
  sStep: Schema.Number,
  sPressed: Schema.NullOr(Schema.String),
  sDraft: Schema.String,
  sAnswer: Schema.NullOr(Schema.String),
  sMenu: Schema.NullOr(Schema.String),
  sNote: Schema.NullOr(Schema.String),
  sChoosing: Schema.Boolean,
  sReading: Schema.Literals(["half", "knowing", "not"]),
  sRemoved: Schema.Array(Schema.String),
  sUndo: Schema.NullOr(Schema.String)
})
type Model = typeof Model.Type

export const ReferencePage = Html.component({
  name: "ReferencePage",
  model: Model,
  message: ReferenceMessage
}).make({
  init: () => ({ theme: "light" as const, step: 1, pressed: null, codeStep: 1, note: "", demoOn: false,
    sStep: lastBeat, sPressed: null, sDraft: "", sAnswer: null, sMenu: null, sNote: null, sChoosing: false, sReading: "half" as const, sRemoved: [], sUndo: null
  }),
  update: {
    ToggledTheme: ($) => $.evolve({ theme: $.model.theme === "light" ? "dark" : "light" }),
    SteppedBack: ($) => $.evolve({ step: Math.max(0, $.model.step - 1), pressed: null }),
    SteppedForward: ($) => $.evolve({ step: Math.min(lastStep, $.model.step + 1) }),
    PressedPremise: ($, { id }) => ($.model.step < lastStep ? $.model : $.evolve({ pressed: id })),
    SteppedCode: ($) => $.evolve({ codeStep: ($.model.codeStep + 1) % codeSignals.length }),
    UpdatedNote: ($, { value }) => $.evolve({ note: value }),
    ToggledDemo: ($) => $.evolve({ demoOn: !$.model.demoOn }),
    SessionStepped: ($, { index }) => $.evolve({ sStep: Math.max(0, Math.min(lastBeat, index)), sMenu: null }),
    SessionPressedPremise: ($, { id }) => ($.model.sStep < lastBeat ? $.model : $.evolve({ sPressed: $.model.sPressed === id ? null : id })),
    SessionUpdatedDraft: ($, { value }) => $.evolve({ sDraft: value }),
    SessionSubmitted: ($) => {
      const answer = $.model.sDraft.trim()
      return answer === ""
        ? $.model
        : $.evolve({ sAnswer: answer, sDraft: "", sRemoved: $.model.sRemoved.filter((r) => r !== "answer"), sUndo: null })
    },
    SessionOpenedMenu: ($, { item }) => $.evolve({ sMenu: item }),
    SessionClosedMenu: ($) => $.evolve({ sMenu: null }),
    SessionPicked: ($, { item, value }) =>
      value === "why"
        ? $.evolve({ sMenu: null, sNote: $.model.sNote === item ? null : item })
        : value === "remove"
        ? $.evolve({ sMenu: null, sNote: null, sRemoved: [...$.model.sRemoved, item], sUndo: item, sChoosing: item === "half" ? false : $.model.sChoosing })
        : item === "half"
        ? $.evolve({ sMenu: null, sChoosing: true })
        : $.evolve({ sMenu: null, sDraft: $.model.sAnswer ?? "", sRemoved: [...$.model.sRemoved, "answer"], sUndo: null }),
    SessionChanging: ($) => $.evolve({ sChoosing: true }),
    SessionChose: ($, { reading }) => $.evolve({ sReading: reading, sChoosing: false }),
    SessionUndid: ($) => $.evolve({ sRemoved: $.model.sRemoved.filter((r) => r !== $.model.sUndo), sUndo: null })
  },
  view: (h, model) =>
    stack(h.div.class("ref").attr("data-theme", model.theme), { gap: 0 }).children(
      Header(h, model),
      stack(h.main.class("ref-main"), { gap: 0 }).children(
        ColourSection(h),
        TypeSection(h),
        ScaleSection(h),
        PrimitivesSection(h, model),
        SessionSection(h, model),
        ComposedSection(h, model),
        text(h.footer.class("ref-footer"), { role: "small", tone: "muted" }).children(
          "Every example on this page is drawn by the primitives in research/design-system/src, rendered with effect 4.2.0. Sources for the colour and type choices are in DECISIONS.md."
        )
      )
    )
})

// ---------------------------------------------------------------------------
// Page parts

const sections = [
  ["colour", "Colour"],
  ["type", "Type"],
  ["scale", "Space and motion"],
  ["primitives", "Primitives"],
  ["session", "Session"],
  ["composed", "Composed"]
] as const

const Header = (h: Html.H<Msg>, model: Model) =>
  stack(h.header.class("ref-header"), { gap: 5 }).children(
    Row(h, { gap: 6, align: "end", justify: "between", wrap: true }).children(
      Stack(h, { gap: 3 }).children(
        Heading(h, 1).children("Socratic tutor design system"),
        Text(h, { tone: "quiet" }).class("ref-lede").children(
          "Tokens and composable primitives for Effect UI. The ground stays quiet so that colour can do one job: point the learner at what matters."
        )
      ),
      Pressable(h, { emphasis: "plain", size: "small", onPress: ReferenceMessage.ToggledTheme() }).children(
        model.theme === "light" ? "Show dark" : "Show light"
      )
    ),
    row(h.nav, { gap: 5, wrap: true }).attr("aria-label", "Sections").children(
      sections.map(([id, label]) => text(h.a.attr("href", `#${id}`), { role: "small" }).class("ref-nav-link").children(label))
    )
  )

const Section = (h: Html.H<Msg>, id: string, title: string, lede: string, ...children: View.Children<Msg, never>) =>
  stack(h.section.class("ref-section").attr("id", id), { gap: 6 }).children(
    Stack(h, { gap: 2 }).children(Heading(h, 2).children(title), Text(h, { tone: "quiet" }).children(lede)),
    ...children
  )

// ---- colour

const neutralRoles = ["ground", "surface", "sunken", "line", "lineStrong", "text", "textQuiet", "textMuted", "textWaiting", "action", "focus"] as const
const neutralNames: Record<(typeof neutralRoles)[number], string> = {
  ground: "Ground",
  surface: "Surface",
  sunken: "Sunken",
  line: "Line",
  lineStrong: "Line, strong",
  text: "Text",
  textQuiet: "Text, quiet",
  textMuted: "Text, muted",
  textWaiting: "Text, waiting",
  action: "Action",
  focus: "Focus"
}

const Swatch = (h: Html.H<Msg>, value: string, name: string) =>
  row(h.div, { gap: 3 }).children(
    h.span.class("ref-chip").style({ background: value }),
    Stack(h).children(Span(h, { role: "small" }).children(name), Span(h, { role: "small", tone: "muted" }).class("ref-hex").children(value))
  )

const Neutrals = (h: Html.H<Msg>, theme: Theme) =>
  box(stack(h.div.attr("data-theme", theme.name), { gap: 4 }), { pad: 5, surface: "ground", line: true, radius: 3 }).children(
    Span(h, { role: "label" }).children(theme.name === "light" ? "Light, the default" : "Dark, on request"),
    grid(h.div, { gap: 3, min: 160 }).children(neutralRoles.map((r) => Swatch(h, theme.neutral[r], neutralNames[r])))
  )

const signalForms: ReadonlyArray<readonly [Link | State, string]> = [
  ["link1", "Underline in text, outline on the stage"],
  ["link2", "Second thing in the same scene"],
  ["link3", "Third, and the most a scene may use"],
  ["agree", "A solid ring; a double underline in text"],
  ["conflict", "Struck through"],
  ["attention", "A highlighter fill"],
  ["own", "Dashed, in ink"]
]
const asSignal = (k: Link | State): Signal => (k.startsWith("link") ? { link: k as Link } : { state: k as State })

const SignalRow = (h: Html.H<Msg>, k: Link | State, form: string) =>
  h.div.class("ref-signal-row").children(
    Row(h, { gap: 2 }).children(
      h.span.class("ref-dot").style({ background: `var(--sig-${k}-line)` }),
      Span(h, { role: "label" }).children(k)
    ),
    Span(h, { tone: "quiet", role: "small" }).children(`${signalMeaning[k]}. ${form}.`),
    Span(h, { role: "reading" }).class("ref-signal-sample").children("the ", Mark(h, asSignal(k)).children("first premise")),
    Node(h, { signal: asSignal(k) }).class("ref-signal-node").children("A premise")
  )

const ContrastList = (h: Html.H<Msg>) => {
  const all = Object.values(themes).flatMap((t) => contrastPairs(t).map((p) => [t.name, ...p] as const))
  const passing = all.filter(([, , fg, bg, min]) => (contrast(fg, bg) ?? 0) >= min).length
  return h.details.class("ref-details").children(
    h.summary.children(text(h.span, { role: "label" }).children(`Contrast: ${passing} of ${all.length} pairs pass`)),
    h.ul.class("ref-contrast").children(
      all.map(([theme, label, fg, bg, min]) => {
        const ratio = contrast(fg, bg) ?? 0
        return row(h.li, { gap: 3 }).children(
          h.span.class("ref-contrast-sample").style({ color: fg, background: bg }).children("Aa"),
          Span(h, { role: "small" }).class("p-grow").children(`${theme}: ${label}`),
          Span(h, { role: "small", tone: "muted", numeric: true, nowrap: true }).children(`${ratio.toFixed(1)} (needs ${min})`)
        )
      })
    )
  )
}

const ColourSection = (h: Html.H<Msg>) =>
  Section(
    h,
    "colour",
    "Colour",
    "Grey ground, ink text, ink buttons. Colour is only for signals, because a cue helps learning when it is rare and marks what matters. Each signal also has a form, so it still reads for colour-blind learners and in greyscale.",
    grid(h.div, { gap: 4, min: 360 }).children(Neutrals(h, themes.light), Neutrals(h, themes.dark)),
    Stack(h, { gap: 0 }).class("ref-signals").children(signalForms.map(([k, form]) => SignalRow(h, k, form))),
    ContrastList(h)
  )

// ---- type

const typeSamples: Record<keyof typeof type, string> = {
  title: "What is virtue?",
  heading: "Meno’s paradox",
  subheading: "Recollection",
  reading: "And how will you inquire, Socrates, into that which you do not know? What will you put forth as the subject of inquiry?",
  body: "Three skills are due today. Each review takes about five minutes.",
  label: "Review Meno’s paradox",
  small: "Level 3 of 5, due on Friday",
  code: "const due = yield* learner.due(\"today\")"
}

const TypeSection = (h: Html.H<Msg>) =>
  Section(
    h,
    "type",
    "Type",
    "Source Serif 4 for reading, Atkinson Hyperlegible Next for the app, and its mono for code. Eight roles, no more. Legibility is the one thing the research asks for: hard-to-read type adds effort and doesn’t help memory.",
    Stack(h, { gap: 0 }).class("ref-type").children(
      (Object.keys(type) as Array<keyof typeof type>).map((role) => {
        const [size, lh, weight, face] = type[role]
        return h.div.class("ref-type-row").children(
          Stack(h, { gap: 1 }).children(
            Span(h, { role: "label" }).children(role),
            Span(h, { role: "small", tone: "muted" }).children(`${size} px on a ${Math.round(size * lh)} px line, weight ${weight}, ${face} face`)
          ),
          Span(h, { role }).children(typeSamples[role])
        )
      })
    )
  )

// ---- space, radius, motion

const ScaleSection = (h: Html.H<Msg>) =>
  Section(
    h,
    "scale",
    "Space and motion",
    "A 4 px step for every gap and padding. Small radii. Motion without overshoot, and none at all when the system asks for reduced motion.",
    grid(h.div, { gap: 8, min: 320 }).children(
      Stack(h, { gap: 2 }).children(
        Span(h, { role: "label" }).children("Space"),
        ...(Object.entries(space) as Array<[string, number]>).filter(([, v]) => v > 0).map(([k, v]) =>
          row(h.div, { gap: 3 }).children(
            Span(h, { role: "small", tone: "muted", numeric: true }).class("ref-scale-key").children(k),
            h.span.class("ref-space-bar").style({ width: `${v}px` }),
            Span(h, { role: "small", tone: "muted", numeric: true }).children(`${v}px`)
          )
        )
      ),
      Stack(h, { gap: 5 }).children(
        Stack(h, { gap: 3 }).children(
          Span(h, { role: "label" }).children("Radius"),
          Row(h, { gap: 4, wrap: true }).children(
            (Object.entries(radius) as Array<[string, number]>).map(([k, v]) =>
              Stack(h, { gap: 1, align: "center" }).children(
                h.span.class("ref-radius-box").style({ borderRadius: `${v}px` }),
                Span(h, { role: "small" }).children(k),
                Span(h, { role: "small", tone: "muted" }).children(`${v} px`)
              )
            )
          )
        ),
        Stack(h, { gap: 3 }).class("ref-motion").children(
          Span(h, { role: "label" }).children("Motion (hover to play)"),
          ...(Object.entries(motion.duration) as Array<[string, number]>).map(([k, v]) =>
            row(h.div, { gap: 3 }).children(
              Span(h, { role: "small", tone: "muted" }).class("ref-scale-key").children(k),
              h.span.class("ref-motion-track").children(h.span.class("ref-motion-dot").style({ transitionDuration: `${v}ms` })),
              Span(h, { role: "small", tone: "muted", numeric: true }).children(`${v}ms`)
            )
          )
        )
      )
    )
  )

// ---- primitives

const Snippet = (h: Html.H<Msg>, label: string, lines: ReadonlyArray<string>) =>
  Code(h, label).class("ref-snippet").children(lines.map((l) => CodeLine(h).children(l)))

const Entry = (h: Html.H<Msg>, name: string, about: string, code: ReadonlyArray<string>, ...example: View.Children<Msg, never>) =>
  h.div.class("ref-entry").children(
    Stack(h, { gap: 3 }).children(
      text(h.h3, { role: "label" }).class("ref-entry-name").children(name),
      Text(h, { role: "small", tone: "quiet" }).children(about),
      Snippet(h, name, code)
    ),
    box(stack(h.div, { gap: 3 }), { pad: 5, surface: "surface", line: true, radius: 3 }).class("ref-example").children(...example)
  )

const PrimitivesSection = (h: Html.H<Msg>, model: Model) =>
  Section(
    h,
    "primitives",
    "Primitives",
    "Each one is a function of an element builder: it adds one class and its options as data attributes, and returns the same builder, so any element can be a stack or a box and you keep chaining .children(). There are no cards, badges or banners; those are compositions.",
    Entry(
      h,
      "stack, row, grid",
      "Flow in a column, a line, or columns that collapse to one on a phone. Gaps come from the 4 px scale.",
      ["row(h.li, { gap: 3, justify: \"between\" })", "grid(h.div, { gap: 4, min: 200 })"],
      Row(h, { gap: 3, wrap: true }).children([1, 2, 3].map((n) => box(h.div, { pad: 3, surface: "sunken", radius: 2 }).children(Span(h, { role: "small" }).children(`Item ${n}`)))),
      grid(h.div, { gap: 2, cols: 3 }).children([1, 2, 3, 4, 5, 6].map((n) => box(h.div, { pad: 3, surface: "sunken", radius: 2 }).children(Span(h, { role: "small", tone: "muted" }).children(String(n)))))
    ),
    Entry(
      h,
      "box",
      "The only container: padding, an optional surface, an optional hairline, a radius. Never nested two deep.",
      ["box(h.aside, { pad: 5, surface: \"surface\", line: true, radius: 3 })"],
      box(h.div, { pad: 5, surface: "ground", line: true, radius: 3 }).children(Text(h, { tone: "quiet" }).children("A box with padding 5 and a line."))
    ),
    Entry(
      h,
      "text, Heading",
      "A role from the type scale and a tone. The element carries the meaning, the role carries the look.",
      ["Heading(h, 2).children(\"Recollection\")", "text(h.time, { role: \"small\", tone: \"muted\", nowrap: true })"],
      Heading(h, 3).children("Recollection"),
      Text(h, { role: "reading" }).children("Then if the truth of all things always existed in the soul, the soul is immortal."),
      Span(h, { role: "small", tone: "muted" }).children("Level 1 of 5, due on Friday")
    ),
    Entry(
      h,
      "Pressable, TextField",
      "Buttons on the kit’s Button: one primary in ink per view, plain beside it, bare in toolbars. A labelled input on the kit’s Field.",
      ["Pressable(h, { emphasis: \"primary\", onPress: Msg.Started() })", "TextField(h, { key: \"note\", label: \"Note\", value, onUpdate })"],
      Row(h, { gap: 3, wrap: true }).children(
        Pressable(h, { emphasis: "primary", onPress: ReferenceMessage.ToggledDemo() }).children("Review"),
        Pressable(h, { emphasis: "plain", pressed: model.demoOn, onPress: ReferenceMessage.ToggledDemo() }).children(model.demoOn ? "On" : "Off"),
        Pressable(h, { emphasis: "bare", size: "small" }).children("Skip"),
        Pressable(h, { emphasis: "plain", disabled: true }).children("Disabled")
      ),
      TextField(h, { key: "note", label: "Your answer", placeholder: "Type a reason", value: model.note, onUpdate: (value) => ReferenceMessage.UpdatedNote({ value }) })
    ),
    Entry(
      h,
      "signal, Mark",
      "Puts a link or a state on any element. Mark is a signalled phrase in running text, and a button when it opens something.",
      ["Mark(h, { link: \"link1\" }).children(\"the first premise\")", "signal(h.tr, { state: \"attention\" })"],
      Text(h, { role: "reading" }).children(
        "Meno’s trap rests on ",
        Mark(h, { link: "link1" }).children("the first premise"),
        ". Your example is a case of ",
        Mark(h, { link: "link2" }).children("half knowing"),
        ", so ",
        Mark(h, { state: "conflict" }).children("either know or don’t"),
        " fails."
      )
    ),
    Entry(
      h,
      "Scene, Node, Join",
      "The stage’s frame and its parts. A focusing scene dims every part without a signal. Node is a button when pressable.",
      ["Scene(h, { label, focusing: true })", "Node(h, { signal: { link: \"link1\" } })", "Join(h, 3)"],
      Scene(h, { label: "Example scene", focusing: true }).class("ref-mini-scene").children(
        grid(h.div, { gap: 3, cols: 3 }).children(
          Node(h, { signal: { link: "link1" } }).children("Premise one"),
          Node(h).children("Premise two"),
          Node(h, { signal: { state: "agree" } }).children("Premise three")
        ),
        Join(h, 3),
        Node(h).children("Conclusion")
      )
    ),
    Entry(
      h,
      "Track, Point",
      "Ordered points on a line: a timeline, the steps of a proof. Horizontal or vertical.",
      ["Track(h, { label: \"Meno, in order\" })", "Point(h, { link: \"link1\" })"],
      Track(h, { label: "The dialogue in order" }).children(
        Point(h).children(Span(h, { role: "small", tone: "muted" }).children("70a"), Span(h, { role: "small" }).children("Can virtue be taught?")),
        Point(h, { link: "link1" }).children(Span(h, { role: "small", tone: "muted" }).children("80d"), Span(h, { role: "small" }).children("The paradox")),
        Point(h).children(Span(h, { role: "small", tone: "muted" }).children("82b"), Span(h, { role: "small" }).children("The slave boy"))
      )
    ),
    Entry(
      h,
      "Code, CodeLine, Token",
      "Numbered code. A signal highlights a line and links it to the tutor’s words. Syntax colour is quiet: weight, grey, one hue for names.",
      ["Code(h, label).children(lines.map((l, i) => CodeLine(h, signals[i])...))"],
      CodeExample(h, model.codeStep),
      Row(h, { gap: 3 }).children(
        Pressable(h, { emphasis: "plain", size: "small", onPress: ReferenceMessage.SteppedCode() }).children("Next highlight"),
        Span(h, { role: "small", tone: "muted" }).children(`${model.codeStep + 1} of ${codeSignals.length}`)
      )
    ),
    Entry(
      h,
      "Word, wordState",
      "The text clock. Words arrive at reading pace; waiting words are faint and hidden from screen readers.",
      ["words.map((w, i) => Word(h, wordState(i, revealed)).children(w))"],
      Text(h, { role: "reading" }).children(
        "Then if half knowing is possible, the first premise is false.".split(" ").flatMap((w, i) => [Word(h, wordState(i, 6)).children(w), " "])
      )
    ),
    Entry(
      h,
      "Caption",
      "The tutor’s words, on the stage, centred under the picture. ask sets the question it waits on, heavier.",
      ["Caption(h).children(\"It rests on \", Mark(h, s).children(\"the first premise\"))", "Caption(h, { ask: true }).children(question)"],
      Caption(h).children("It rests on ", Mark(h, { link: "link1" }).children("the first premise"), "."),
      Caption(h, { ask: true }).children("Which premise would Meno defend?")
    ),
    Entry(
      h,
      "Guess",
      "A guess stated instead of a question, corrected in place. The tutor still asks the Socratic question; everything else it states.",
      ["Guess(h, { text: \"I read your example as half knowing.\", onChange })"],
      Guess(h, { text: "I read your example as half knowing.", onChange: ReferenceMessage.SessionChanging() })
    ),
    Entry(
      h,
      "Item, ItemActions",
      "Puts the same ··· menu on anything the tutor made: Why the tutor thinks this, Not what I meant, Remove. Built on the kit Menu, so arrow keys, typeahead and Escape work.",
      ["Item(h, { open }).children(Node(h, ...), ItemActions(h, { key, label, open, onOpen, onClose, onPick }))"],
      Item(h, { open: model.sMenu === "demo" }).children(
        Node(h, { signal: { state: "own" } }).children("Your example: a word on the tip of your tongue."),
        ItemActions(h, {
          key: "demo",
          label: "Actions for your example",
          open: model.sMenu === "demo",
          onOpen: ReferenceMessage.SessionOpenedMenu({ item: "demo" }),
          onClose: ReferenceMessage.SessionClosedMenu(),
          onPick: () => ReferenceMessage.SessionClosedMenu()
        })
      )
    ),
    Entry(
      h,
      "StepDots",
      "The beats of a scene. Filled dots are past, the large one is now; pressing one replays that beat.",
      ["StepDots(h, { count: 5, current, label, onStep: (i) => Msg.Stepped({ index: i }) })"],
      StepDots(h, { count: beats.length, current: model.sStep, label: "Steps (example)", onStep: (index) => ReferenceMessage.SessionStepped({ index }) })
    ),
    Entry(
      h,
      "AskBar",
      "A box that only waits. What is sent joins the stage, never a transcript. Send turns primary once there is text.",
      ["AskBar(h, { label, value, placeholder, onUpdate, onSubmit })"],
      Text(h, { role: "small", tone: "muted" }).children("Shown live in the session below.")
    )
  )

const CodeExample = (h: Html.H<Msg>, step: number) => {
  const signals = codeSignals[step] ?? {}
  return Code(h, "Counting what is due")
    .attr("data-focusing", Object.keys(signals).length > 0 ? "" : undefined)
    .children(codeLines.map((tokens, i) => CodeLine(h, signals[i]).children(tokens.map(([kind, value]) => Token(h, kind, value)))))
}

// ---- composed

const todayItems = [
  { title: "Meno’s paradox", course: "Plato’s Meno", level: 3, due: "Today" },
  { title: "Recollection", course: "Plato’s Meno", level: 1, due: "Today" },
  { title: "Layers and services", course: "Effect 4", level: 4, due: "Friday" }
]

const TodayList = (h: Html.H<Msg>) =>
  box(stack(h.div, { gap: 4 }), { pad: 6, surface: "surface", line: true, radius: 3 }).children(
    Row(h, { gap: 4, justify: "between" }).children(Heading(h, 3).children("Today"), Span(h, { role: "small", tone: "muted" }).children("2 due")),
    stack(h.ul.class("ref-list"), { gap: 0 }).children(
      todayItems.map((item, i) =>
        row(h.li.class("ref-list-row"), { gap: 4 }).children(
          Stack(h, { gap: 1 }).class("p-grow").children(
            Span(h, { role: "label" }).children(item.title),
            Span(h, { role: "small", tone: "muted" }).children(`Level ${item.level} of 5 in ${item.course}`)
          ),
          Span(h, { role: "small", tone: "muted", nowrap: true }).children(item.due),
          Pressable(h, { emphasis: i === 0 ? "primary" : "plain", size: "small" }).children(item.due === "Today" ? "Review" : "Open")
        )
      )
    )
  )

const SceneDemo = (h: Html.H<Msg>, model: Model) => {
  const step = steps[model.step]!
  const answering = model.step === lastStep
  const nodeSignal = (id: string): Signal | undefined =>
    model.pressed === id ? { ...step.nodes[id], state: "own" } : step.nodes[id]
  const focusing = Object.keys(step.nodes).length > 0 || step.halfKnowing !== null || step.conclusion !== undefined
  return stack(h.div, { gap: 5 }).children(
    Text(h, { role: "reading" }).class("ref-says").attr("aria-live", "polite").children(
      step.says.map((p) => (typeof p === "string" ? p : Mark(h, p.signal).children(p.text)))
    ),
    Scene(h, { label: "Meno’s argument", focusing }).children(
      SceneBar(h).children(
        Span(h, { role: "small", tone: "muted" }).class("p-grow").children("Meno 80d–e"),
        Span(h, { role: "small", tone: "muted", numeric: true }).children(`Step ${model.step + 1} of ${steps.length}`)
      ),
      SceneBody(h).children(
        grid(h.div, { gap: 3, cols: 3 }).children(
          premises.map((p) =>
            Node(h, {
              signal: nodeSignal(p.id),
              ...(answering ? { onPress: ReferenceMessage.PressedPremise({ id: p.id }) } : {})
            }).children(p.label)
          )
        ),
        step.halfKnowing !== null &&
          grid(h.div, { gap: 3, cols: 3 }).children(Node(h, { signal: step.halfKnowing }).children("Half knowing: the word on the tip of your tongue.")),
        Join(h, 3),
        Node(h, { signal: step.conclusion }).class("ref-conclusion").children(conclusion)
      )
    ),
    Row(h, { gap: 3 }).children(
      Pressable(h, { emphasis: "plain", size: "small", disabled: model.step === 0, onPress: ReferenceMessage.SteppedBack() }).children("Back"),
      Pressable(h, { emphasis: "primary", size: "small", disabled: model.step === lastStep, onPress: ReferenceMessage.SteppedForward() }).children("Next"),
      model.pressed !== null &&
        Span(h, { role: "small", tone: "quiet" }).children(`You picked: ${premises.find((p) => p.id === model.pressed)?.label ?? ""}`)
    )
  )
}

// ---------------------------------------------------------------------------
// The session screen (agreed 2026-12-15): the stage is the conversation

type Reading = "half" | "knowing" | "not"
const readings: ReadonlyArray<readonly [Reading, string, string]> = [
  ["half", "Half knowing", "Half knowing: the word on the tip of your tongue."],
  ["knowing", "Knowing", "Knowing: you know the word, you just can’t say it yet."],
  ["not", "Not knowing", "Not knowing: the word is gone until you find it."]
]
const readingOf = (r: Reading) => readings.find(([k]) => k === r)!

interface Beat {
  readonly says: ReadonlyArray<Phrase>
  readonly ask?: string
  readonly p1?: Signal
  readonly half: boolean
  readonly conclusion?: Signal
}
const beats: ReadonlyArray<Beat> = [
  { says: ["Meno says inquiry is impossible. Here is his argument."], half: false },
  { says: ["It rests on ", { text: "the first premise", signal: { link: "link1" } }, ": you either know a thing or you don’t."], p1: { link: "link1" }, half: false },
  { says: ["You said a word can be on the tip of your tongue. That is ", { text: "half knowing", signal: { state: "own" } }, "."], p1: { link: "link1" }, half: true },
  {
    says: ["So if half knowing is possible, ", { text: "the first premise is false", signal: { link: "link1", state: "conflict" } }, ", and ", { text: "the conclusion", signal: { state: "attention" } }, " no longer follows."],
    p1: { link: "link1", state: "conflict" },
    half: true,
    conclusion: { state: "attention" }
  },
  {
    says: ["So if half knowing is possible, ", { text: "the first premise is false", signal: { link: "link1", state: "conflict" } }, ", and ", { text: "the conclusion", signal: { state: "attention" } }, " no longer follows."],
    ask: "Which premise would Meno try to defend now?",
    p1: { link: "link1", state: "conflict" },
    half: true,
    conclusion: { state: "attention" }
  }
]
const lastBeat = beats.length - 1

const why: Record<string, string> = {
  half: "Why: you wrote “I know it and I don’t”, which is neither of Meno’s two cases.",
  answer: "Why: you typed this while the question about the premises was open."
}

const SessionMap = (h: Html.H<Msg>, model: Model, beat: Beat) => {
  const answering = model.sStep === lastBeat
  const reading = readingOf(model.sReading)
  const breaksP1 = model.sReading === "half" && !model.sRemoved.includes("half")
  const p1Signal: Signal | undefined = beat.p1 === undefined ? undefined : breaksP1 ? beat.p1 : { link: "link1" }
  const premiseSignal = (id: string, s: Signal | undefined): Signal | undefined =>
    model.sPressed === id ? { ...s, state: "own" } : s
  const premise = (p: Premise, s: Signal | undefined) =>
    Node(h, {
      signal: premiseSignal(p.id, s),
      ...(answering ? { onPress: ReferenceMessage.SessionPressedPremise({ id: p.id }) } : {})
    }).children(p.label)
  const note = (id: string) =>
    model.sNote === id && Text(h, { role: "small", tone: "quiet" }).class("ref-session-note").children(why[id] ?? "")

  const halfItem = beat.half && !model.sRemoved.includes("half") &&
    Stack(h, { gap: 0 }).children(
      Item(h, { open: model.sMenu === "half" }).children(
        Node(h, { signal: { state: "own" } }).children(reading[2]),
        ItemActions(h, {
          key: "half",
          label: "Actions for your example",
          open: model.sMenu === "half",
          onOpen: ReferenceMessage.SessionOpenedMenu({ item: "half" }),
          onClose: ReferenceMessage.SessionClosedMenu(),
          onPick: (value) => ReferenceMessage.SessionPicked({ item: "half", value })
        })
      ),
      model.sChoosing
        ? Row(h, { gap: 2, wrap: true }).class("ref-session-choices").children(
          readings.map(([k, label]) =>
            Pressable(h, { size: "small", emphasis: "plain", pressed: model.sReading === k, onPress: ReferenceMessage.SessionChose({ reading: k }) }).children(label)
          )
        )
        : Guess(h, { text: `I read your example as ${reading[1].toLowerCase()}.`, onChange: ReferenceMessage.SessionChanging() }),
      note("half")
    )

  const answerItem = model.sAnswer !== null && !model.sRemoved.includes("answer") &&
    Stack(h, { gap: 0 }).children(
      Item(h, { open: model.sMenu === "answer" }).children(
        Node(h, { signal: { state: "own" } }).children(`“${model.sAnswer}”`),
        ItemActions(h, {
          key: "answer",
          label: "Actions for your answer",
          open: model.sMenu === "answer",
          onOpen: ReferenceMessage.SessionOpenedMenu({ item: "answer" }),
          onClose: ReferenceMessage.SessionClosedMenu(),
          onPick: (value) => ReferenceMessage.SessionPicked({ item: "answer", value })
        })
      ),
      Guess(h, { text: "I read this as your answer to which premise Meno defends.", onChange: ReferenceMessage.SessionPicked({ item: "answer", value: "not-meant" }) }),
      note("answer")
    )

  const removed = model.sUndo !== null &&
    Guess(h, { text: model.sUndo === "half" ? "Took your example off the map." : "Took your answer off the map.", changeLabel: "Undo", onChange: ReferenceMessage.SessionUndid() })

  return stack(h.div.class("ref-session-map"), { gap: 4 }).children(
    grid(h.div.class("ref-session-cols"), { gap: 4, cols: 3 }).children(
      Stack(h, { gap: 4 }).children(premise(premises[0]!, p1Signal), halfItem),
      Stack(h, { gap: 4 }).children(premise(premises[1]!, undefined), answerItem),
      Stack(h, { gap: 4 }).children(premise(premises[2]!, undefined))
    ),
    Join(h, 3).class("ref-session-join"),
    Row(h, { justify: "center" }).children(
      Node(h, { signal: breaksP1 ? beat.conclusion : undefined }).class("ref-session-conclusion").children(conclusion)
    ),
    removed
  )
}

const SessionScreen = (h: Html.H<Msg>, model: Model) => {
  const beat = beats[model.sStep]!
  const focusing = model.sStep > 0 && model.sStep < lastBeat
  return stack(h.div.class("ref-session"), { gap: 4 }).children(
    row(h.header.class("ref-session-top"), { gap: 3 }).children(
      Text(h).class("p-grow").children(
        Span(h, { role: "label" }).children("Meno’s paradox"),
        " ",
        Span(h, { tone: "muted" }).children("from Plato’s Meno")
      ),
      Pressable(h, { emphasis: "bare", size: "small" }).children("End session")
    ),
    Scene(h, { label: "Meno’s argument", focusing }).class("ref-session-stage").children(
      SceneBar(h).children(Span(h, { role: "small", tone: "muted" }).children("Meno 80d–e")),
      SceneBody(h).children(SessionMap(h, model, beat)),
      stack(h.div.class("ref-session-captions").attr("aria-live", "polite"), { gap: 2 }).children(
        Caption(h).children(beat.says.map((p) => (typeof p === "string" ? p : Mark(h, p.signal).children(p.text)))),
        beat.ask !== undefined && Caption(h, { ask: true }).children(beat.ask)
      ),
      row(h.div.class("ref-session-steps"), { gap: 4, justify: "center" }).children(
        Span(h, { role: "small", tone: "muted", numeric: true }).class("ref-session-count").children(`Step ${model.sStep + 1} of ${beats.length}`),
        StepDots(h, { count: beats.length, current: model.sStep, label: "Steps of this scene", onStep: (index) => ReferenceMessage.SessionStepped({ index }) }),
        h.span.class("ref-session-count").attr("aria-hidden", "true")
      )
    ),
    Row(h, { justify: "center" }).children(
      AskBar(h, {
        label: "Your answer",
        value: model.sDraft,
        placeholder: model.sStep === lastBeat ? "Press a premise, or type your answer" : "Ask the tutor",
        onUpdate: (value) => ReferenceMessage.SessionUpdatedDraft({ value }),
        onSubmit: ReferenceMessage.SessionSubmitted()
      })
    )
  )
}

const SessionSection = (h: Html.H<Msg>, model: Model) =>
  Section(
    h,
    "session",
    "The session",
    "The agreed session screen, built from the primitives. There is no chat panel: the tutor’s words are captions on the stage, you answer by pressing a premise or in the box below, and what you say joins the map as your own dashed node. Step back with the dots, press Change on the guess, or open ··· on your example.",
    SessionScreen(h, model)
  )

const ComposedSection = (h: Html.H<Msg>, model: Model) =>
  Section(
    h,
    "composed",
    "Composed from primitives",
    "Two examples built only from the pieces above. The scene shows colour linking the tutor’s words to the picture: the phrase and its premise share a hue, everything else dims, and conflict strikes through. The session rail will be redesigned on top of these.",
    grid(h.div, { gap: 6, min: 320 }).class("ref-composed").children(TodayList(h), Divider(h, { axis: "vertical" }).class("ref-hide")),
    SceneDemo(h, model)
  )

// Re-exported for tests of the page's data.
export { signal as _signal }
