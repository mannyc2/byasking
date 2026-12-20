/**
 * What the landing page promises about where a learner's data lives and what it costs, and the diagram that shows
 * the first half: each learner's own store, reached only through a token that names it.
 */
import type { DiagramModel } from "@tutor/ui/session-stage/logic"

const yours = { link: "link1" } as const
const where = { link: "link2" } as const

/** The path a request takes, drawn as a flowchart in the tutor's look by effect-diagram. */
export const ARCHITECTURE: DiagramModel = {
  _tag: "Diagram",
  label: "Where your learning lives",
  nodes: [
    { id: "agent", text: "Your agent, the terminal, the app or this site", madeBy: "source" },
    { id: "edge", text: "The edge checks your token, with no lookup", madeBy: "source" },
    { id: "store", text: "Your own store: every check, level and review", madeBy: "source" },
    { id: "region", text: "Can be kept in the EU", madeBy: "source" },
    { id: "owner", text: "A course's owner sees counts only", madeBy: "source" }
  ],
  edges: [
    { from: "agent", to: "edge", words: "Every request goes to the edge first" },
    { from: "edge", to: "store", words: "The edge sends it to your store, and no one else's" },
    { from: "store", to: "region", words: "Your store can be kept in the EU" },
    { from: "store", to: "owner", words: "A course's owner gets counts, never your answers" }
  ],
  outline: [
    { text: "Your agent, the terminal, the app or this site sends each request to the edge.", depth: 0 },
    { text: "The edge checks your token without a lookup, then sends the request to your own store.", depth: 0 },
    { text: "Your store holds every check, level and review, and no one else's.", depth: 1 },
    { text: "A store can be kept in the EU, and its token says so.", depth: 1 },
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
    title: "A store of your own",
    body: "Everything you learn sits in a Durable Object that belongs to you alone. An agent reaches it only with your token, and a revoked token stops on the next request."
  },
  {
    title: "Ready for the EU",
    body: "A store can be kept in Cloudflare's EU jurisdiction. Its token says where it lives, so no request has to look that up."
  },
  {
    title: "Owners see counts",
    body: "Share a course, and you see how many enrolled, are active this week and finished. Never anyone's answers or levels."
  },
  {
    title: "Yours to take or delete",
    body: "Export everything at any time. Delete your account, and your store goes with it."
  }
]

export interface Plan {
  readonly name: string
  readonly price: string
  readonly body: string
  readonly includes: ReadonlyArray<string>
}

/** Open core: the code is public, and the hosted model is what's paid for. Beats from your own agent stay free. */
export const PLANS: ReadonlyArray<Plan> = [
  {
    name: "Free",
    price: "Free, for good",
    body: "Teach with the agent you already use, over MCP, or on this site with your own Anthropic key.",
    includes: [
      "Every course, check, level and review",
      "Claude Code, claude.ai, the terminal and the iPhone app",
      "Your own key, kept encrypted"
    ]
  },
  {
    name: "Hosted",
    price: "A monthly plan",
    body: "We run the model for you. Its monthly budget is shown before each session, and nothing runs past it.",
    includes: [
      "Everything in Free",
      "Our model on the stage, with no key to manage",
      "When the budget is spent, your own key takes over, or the next month does"
    ]
  }
]

/** The code is public under MIT, so the free plan can't be taken away. */
export const OPEN_SOURCE = "The code is open source under the MIT licence."
