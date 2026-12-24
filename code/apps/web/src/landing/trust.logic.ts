/**
 * What the landing page promises about where a learner's data lives and what it costs, and the diagram that shows
 * the first half: each learner's own record, reached only by them and what they connect.
 */
import type { DiagramModel } from "@tutor/ui/session-stage/logic"

const yours = { link: "link1" } as const
const where = { link: "link2" } as const

/** The path a request takes, drawn as a flowchart in the tutor's look by effect-diagram. */
export const ARCHITECTURE: DiagramModel = {
  _tag: "Diagram",
  label: "Where your learning lives",
  nodes: [
    { id: "agent", text: "Claude, the terminal, the app or this site", madeBy: "source" },
    { id: "edge", text: "We check that it's you", madeBy: "source" },
    { id: "store", text: "Your own record: every check, level and review", madeBy: "source" },
    { id: "region", text: "Can be kept in the EU", madeBy: "source" },
    { id: "owner", text: "A course's owner sees counts only", madeBy: "source" }
  ],
  edges: [
    { from: "agent", to: "edge", words: "Every request is checked first" },
    { from: "edge", to: "store", words: "It goes on to your record, and no one else's" },
    { from: "store", to: "region", words: "Your record can be kept in the EU" },
    { from: "store", to: "owner", words: "A course's owner gets counts, never your answers" }
  ],
  outline: [
    { text: "You learn with Claude, the terminal, the app or this site.", depth: 0 },
    { text: "We check that it's you, and open your own record.", depth: 0 },
    { text: "Your record holds every check, level and review of yours, and no one else's.", depth: 1 },
    { text: "It can be kept in the EU.", depth: 1 },
    { text: "A course's owner sees how many enrolled, are active, and finished. Never your answers.", depth: 0 }
  ],
  signals: { store: yours, "edge>store": yours, region: where }
}

export interface Pledge {
  readonly title: string
  readonly body: string
}

export const PLEDGES: ReadonlyArray<Pledge> = [
  {
    title: "A record of your own",
    body: "Everything you learn is kept apart from everyone else's. An app reaches it only if you allow it, and you can stop it in Settings at any time."
  },
  {
    title: "In the EU if you like",
    body: "Your record can be made and kept inside the EU. Pick it below, before your first sign-in."
  },
  {
    title: "Owners see counts",
    body: "Share a course, and you see how many enrolled, are active this week and finished. Never anyone's answers or levels."
  },
  {
    title: "Yours to take or delete",
    body: "Export everything at any time. Delete your account, and your record goes with it."
  }
]

export interface Plan {
  readonly name: string
  readonly price: string
  readonly body: string
  readonly includes: ReadonlyArray<string>
}

/** Open core: the code is public, and the hosted model is what's paid for. Lessons from your own agent stay free. */
export const PLANS: ReadonlyArray<Plan> = [
  {
    name: "Free",
    price: "Free, for good",
    body: "Your first lesson on this site is on us. After it, learn with the Claude you already have, or with your own Anthropic key.",
    includes: [
      "Every course, check, level and review",
      "Claude Code, claude.ai, the terminal and the iPhone app",
      "Your own key, kept encrypted"
    ]
  },
  {
    name: "Hosted",
    price: "A monthly plan",
    body: "We run the tutor for you. Its monthly budget is shown before each session, and nothing runs past it.",
    includes: [
      "Everything in Free",
      "The tutor on this site, with nothing to set up",
      "When the budget is spent, your own key takes over, or the next month does"
    ]
  }
]

/** The code is public under MIT, so the free plan can't be taken away. */
export const OPEN_SOURCE = "The code is open source under the MIT licence."
