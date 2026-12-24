/** What the dashboard's exhibits show: one learner a few weeks into Plato's Meno. */
import { Level } from "@tutor/domain"
import type {
  EvidenceCheck,
  HistorySession,
  MapEdge,
  MapSkill,
  Misconception,
  NavItem
} from "@tutor/ui/dashboard/logic"
import type { Sync } from "../core/define.ts"
import { inTime } from "./samples.ts"

/** The places to go. Pressing one moves the mark, so the exhibit shows the change. */
export const navItems = (current: string, due: number, go: (key: string) => Sync): ReadonlyArray<NavItem<Sync>> =>
  [
    { key: "today", label: "Today", icon: "check" as const, count: due, counted: "due" },
    { key: "courses", label: "Courses", icon: "open" as const },
    { key: "history", label: "History", icon: "replay" as const },
    { key: "settings", label: "Settings", icon: "settings" as const }
  ].map((item) => ({ ...item, current: item.key === current, onPress: go(item.key) }))

export const checks: ReadonlyArray<EvidenceCheck> = [
  {
    key: "boy",
    question: "What does the boy get wrong first?",
    answer: "He doubles the side, and thinks that doubles the square.",
    outcome: "wrong",
    by: "claude_code",
    at: inTime({ hours: -3 }),
    status: { _tag: "Corrected", to: "correct", at: inTime({ hours: -1 }) }
  },
  {
    key: "search",
    question: "Why can't Meno search for what he doesn't know?",
    answer: "He wouldn't recognise it if he found it.",
    outcome: "correct",
    by: "claude_code",
    at: inTime({ hours: -2 }),
    status: { _tag: "Recorded" }
  },
  {
    key: "learning",
    question: "Is recollection the same as learning?",
    outcome: "partial",
    by: "cursor",
    at: inTime({ days: -1 }),
    status: { _tag: "Recorded" }
  },
  {
    key: "horns",
    question: "Name the two horns of the dilemma.",
    outcome: "wrong",
    by: "chatgpt",
    at: inTime({ days: -2 }),
    status: { _tag: "Voided", reason: "The question asked for three." }
  }
]

export const mapSkills = (placing: boolean): ReadonlyArray<MapSkill> => [
  {
    key: "paradox",
    name: "Meno's paradox",
    href: "#paradox",
    state: "mastered",
    level: Level.make(5),
    target: Level.make(4),
    due: inTime({ days: 12 })
  },
  {
    key: "virtue",
    name: "Can virtue be taught?",
    href: "#virtue",
    state: "at_target",
    level: Level.make(3),
    target: Level.make(3),
    due: inTime({ days: 4 })
  },
  {
    key: "recollection",
    name: "Recollection",
    href: "#recollection",
    state: "due",
    level: Level.make(2),
    target: Level.make(4),
    due: inTime({ hours: -3 })
  },
  {
    key: "square",
    name: "Doubling the square",
    href: "#square",
    state: placing ? "placing" : "in_progress",
    level: Level.make(1),
    due: inTime({ days: 1 }),
    own: true
  },
  { key: "opinion", name: "True opinion", href: "#opinion", state: "locked", level: Level.make(0), due: null }
]

export const mapEdges: ReadonlyArray<MapEdge> = [
  { from: "paradox", to: "recollection" },
  { from: "recollection", to: "square" },
  { from: "virtue", to: "opinion" },
  { from: "square", to: "opinion" }
]

export const misconceptions: ReadonlyArray<Misconception> = [
  {
    key: "belief",
    text: "Knowing is just having a true belief.",
    status: "open",
    lastSeen: inTime({ days: -1 }),
    seen: [
      { quote: "If I believe it and it's true, then I know it.", from: "Your answer on Friday" },
      { quote: "The road to Larissa is the same either way.", from: "Your answer on Tuesday" }
    ]
  },
  {
    key: "lifetime",
    text: "Recollection means remembering earlier in this life.",
    status: "resolved",
    lastSeen: inTime({ days: -9 }),
    seen: [{ quote: "He must have learned it as a child.", from: "Your answer on 10 December" }]
  }
]

export const pastSessions: ReadonlyArray<HistorySession> = [
  {
    key: "meno",
    course: "Plato's Meno",
    agent: "claude_code",
    at: inTime({ hours: -4 }),
    minutes: 25,
    skills: [
      {
        key: "paradox",
        name: "Meno's paradox",
        href: "#paradox",
        outcomes: ["wrong", "correct", "correct"],
        removed: 0
      },
      { key: "recollection", name: "Recollection", href: "#recollection", outcomes: ["partial"], removed: 0 },
      { key: "square", name: "Doubling the square", href: "#square", outcomes: ["correct"], removed: 1 }
    ]
  },
  {
    key: "effect",
    course: "Effect 4",
    agent: "cursor",
    at: inTime({ days: -1, hours: -2 }),
    minutes: 12,
    skills: [{ key: "layers", name: "Layers and services", href: "#layers", outcomes: ["correct"], removed: 0 }]
  },
  {
    key: "talk",
    course: "Plato's Meno",
    agent: "claude_code",
    at: inTime({ days: -1, hours: -5 }),
    minutes: 6,
    skills: []
  }
]
