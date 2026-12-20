/** What the dashboard's exhibits show: one learner a few weeks into Plato's Meno. */
import { Level } from "@tutor/domain"
import type { EvidenceCheck, HistoryEntry, MapEdge, MapSkill, Misconception, NavItem } from "@tutor/ui/dashboard/logic"
import { inTime } from "./samples.ts"

/** The places to go. Pressing one moves the mark, so the exhibit shows the change. */
export const navItems = <M>(current: string, due: number, go: (key: string) => M): ReadonlyArray<NavItem<M>> =>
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
    status: { _tag: "Corrected", to: "correct", at: inTime({ hours: -1 }) },
    skill: "Recollection",
    course: "Plato's Meno"
  },
  {
    key: "search",
    question: "Why can't Meno search for what he doesn't know?",
    answer: "He wouldn't recognise it if he found it.",
    outcome: "correct",
    by: "claude_code",
    at: inTime({ hours: -2 }),
    status: { _tag: "Recorded" },
    skill: "Meno's paradox",
    course: "Plato's Meno"
  },
  {
    key: "learning",
    question: "Is recollection the same as learning?",
    outcome: "partial",
    by: "cursor",
    at: inTime({ days: -1 }),
    status: { _tag: "Recorded" },
    skill: "Recollection",
    course: "Plato's Meno"
  },
  {
    key: "horns",
    question: "Name the two horns of the dilemma.",
    outcome: "wrong",
    by: "chatgpt",
    at: inTime({ days: -2 }),
    status: { _tag: "Voided", reason: "The question asked for three." },
    skill: "Meno's paradox",
    course: "Plato's Meno"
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

export const historyEntries: ReadonlyArray<HistoryEntry> = [
  ...checks.map((check): HistoryEntry => ({ _tag: "Check", check })),
  {
    _tag: "Session",
    session: {
      key: "meno",
      course: "Plato's Meno",
      agent: "claude_code",
      at: inTime({ hours: -4 }),
      minutes: 25,
      skills: 3,
      replay: "#replay"
    }
  },
  {
    _tag: "Session",
    session: {
      key: "effect",
      course: "Effect 4",
      agent: "cursor",
      at: inTime({ days: -1, hours: -2 }),
      minutes: 12,
      skills: 1,
      replay: "#replay"
    }
  }
]
