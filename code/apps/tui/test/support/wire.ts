/** One learner's world, as the tutor's server sends it. Ada has two courses, and a review due in one of them. */

export const at = "2026-12-19T09:00:00Z"
export const learner = { email: "ada@example.com" }

export const deviceCode = {
  device_code: "device-secret",
  user_code: "WDJB-MJHT",
  verification_uri: "https://tutor.example/device",
  verification_uri_complete: "https://tutor.example/device?user_code=WDJB-MJHT",
  expires_in: 600,
  interval: 5
}

const skill = (skillId: string, name: string, level: number, more: object = {}) => ({
  skillId,
  name,
  prerequisites: [],
  level,
  dueAt: null,
  misconceptions: [],
  ...more
})

export const meno = {
  courseId: "meno",
  title: "Plato's Meno",
  version: 1,
  skills: [
    skill("paradox", "Meno's paradox", 2, {
      dueAt: "2026-12-18T08:00:00Z",
      misconceptions: ["all_or_nothing_knowing"]
    }),
    skill("recollection", "Recollection", 1, { prerequisites: ["paradox"] }),
    skill("opinion", "True opinion", 0, { prerequisites: ["recollection"] })
  ],
  nextSkill: { skillId: "paradox", name: "Meno's paradox", level: 2 },
  activeAgent: null
}

const summary = (course: typeof meno, due: number) => ({
  ...course,
  skills: course.skills.length,
  due,
  started: true,
  learned: 0
})

export const courses = {
  courses: [
    summary(meno, 1),
    {
      courseId: "fibers",
      title: "Effect fibers",
      version: 1,
      skills: 4,
      due: 0,
      started: false,
      learned: 0,
      nextSkill: null,
      activeAgent: null
    }
  ]
}

export const due = {
  dueNow: [{ courseId: "meno", skillId: "paradox", name: "Meno's paradox", level: 2, dueAt: "2026-12-18T08:00:00Z" }],
  dueLaterToday: [],
  nextDueAt: "2026-12-21T08:00:00Z"
}

export const agents = { agents: ["claude_code"], address: "https://tutor.example/mcp" }

export const check = {
  checkId: "0f0a1f6e-6a39-4c5c-9b53-0d2f3f0a0001",
  at: "2026-12-12T09:00:00Z",
  kind: "practice",
  outcome: "partial",
  prompted: false,
  hintCount: 1,
  targetLevel: 2,
  misconceptions: ["all_or_nothing_knowing"],
  resolvedMisconceptions: [],
  voided: false
}

export const history = { checks: [check], levelChanges: [], nextBefore: null }

export const emptyStage = (courseId: string) => ({
  courseId,
  sessionId: null,
  beats: [],
  ownNodes: [],
  pendingAnswer: null,
  steer: null
})

export const source = {
  sourceId: "meno-text",
  title: "Meno",
  edition: "Loeb Classical Library, 1924",
  translator: "W. R. M. Lamb",
  licence: "Public domain",
  referenceScheme: "stephanus",
  includesOriginal: false,
  status: "ready",
  createdAt: at
}

export const passage = {
  source,
  units: [
    {
      ref: "80d",
      text: "Why, on what lines will you look, Socrates, for a thing of whose nature you know nothing at all?",
      original: null
    },
    { ref: "80e", text: "I understand the point you would make, Meno.", original: null }
  ],
  nextRef: null
}

const part = (id: string, text: string, madeBy = "source", more: object = {}) => ({ id, text, madeBy, ...more })

const beat = (seq: number, more: object) => ({
  beatId: `beat-${seq}`,
  sessionId: "session-1",
  courseId: "meno",
  seq,
  revision: 1,
  skillId: "paradox",
  title: "Meno's paradox",
  captions: [{ text: "Here is the argument." }],
  ask: null,
  citations: [],
  marks: [],
  focus: null,
  createdAt: `2026-12-19T09:0${seq}:00Z`,
  ...more
})

export const argument = {
  _tag: "ArgumentMap",
  label: "Meno's argument",
  layout: "converging",
  premises: [
    part("p1", "You either know it or you do not.", "source", { name: "the choice" }),
    part("p2", "If you know it, you need not inquire."),
    part("p3", "He leaves out half knowing.", "tutor", {
      name: "this reading",
      why: "He treats knowing as all or nothing."
    })
  ],
  conclusion: part("end", "So inquiry is impossible.")
}

/** Asks for a part of the stage or for words. */
export const asksWords = beat(1, {
  scene: argument,
  ask: { _tag: "Stage", says: { text: "Which premise is the weak one?" } },
  citations: [{ label: "80d", title: "Meno 80d", passage: "How will you look for something?" }]
})

/** Asks for one of three choices. */
export const asksChoice = beat(2, {
  scene: {
    _tag: "Timeline",
    label: "Socrates in Athens",
    axis: "horizontal",
    points: [
      part("born", "Born", "source", { when: { words: "470 BC" } }),
      part("trial", "Trial", "source", { when: { words: "399 BC" } })
    ]
  },
  captions: [{ text: "Plato wrote it later." }],
  ask: {
    _tag: "Choice",
    says: { text: "When is it set?" },
    choices: [
      { value: "early", label: "Before the war" },
      { value: "late", label: "Just before the trial" },
      { value: "after", label: "After his death" }
    ]
  }
})

/** States what the tutor took the learner to mean. */
export const guesses = beat(3, {
  scene: argument,
  captions: [{ text: "You pointed at the third." }],
  ask: { _tag: "Words", says: { text: "Why does that matter?" } },
  guess: {
    under: "p3",
    lead: "I took that to mean",
    value: "half",
    readings: [
      { value: "half", words: "he forgets half knowing" },
      { value: "words", words: "he plays with words" }
    ]
  }
})

export const diagram = beat(4, {
  scene: {
    _tag: "Diagram",
    label: "How the argument runs",
    nodes: [part("know", "Know it"), part("not", "Don't know it"), part("stuck", "No inquiry")],
    edges: [
      { from: "know", to: "stuck" },
      { from: "not", to: "stuck" }
    ],
    outline: [
      { text: "Knowing it leads to no inquiry", depth: 0 },
      { text: "Not knowing it does too", depth: 0 }
    ],
    signals: {}
  },
  captions: [{ text: "Both ways end in one place." }],
  ask: { _tag: "Words", says: { text: "What is missing between them?" } }
})

export const reading = beat(5, {
  scene: {
    _tag: "Passage",
    label: "Meno 80d",
    source: "Meno",
    units: passage.units.map(({ ref, text }) => ({ ref, text }))
  },
  captions: [{ text: "Read it again." }],
  ask: { _tag: "Stage", says: { text: "Where does he change the question?" } }
})

export const session = (...beats: ReadonlyArray<object>) => ({
  ...emptyStage("meno"),
  sessionId: "session-1",
  beats
})

/** The course while Claude Code teaches it. */
export const taught = { ...meno, activeAgent: "claude_code" }

/** A part as the tutor draws one of its own, with why it's there: only a course's texts can be the source's words. */
const drawn = (piece: object) => ({ why: "It's how Meno argues.", ...piece, madeBy: "tutor" })

/** A hosted turn's own beat, as it comes over the stream. */
export const hostedBeat = {
  id: "reading",
  says: ["He asks how you would even begin."],
  scene: {
    ...argument,
    premises: argument.premises.map(drawn),
    conclusion: drawn(argument.conclusion),
    additions: []
  },
  cues: [],
  ask: { _tag: "Words", says: ["What would you say to him?"] }
}

/** The last event of a turn that was kept. */
export const done = { _tag: "Done", finishReason: "stop", inputTokens: 900, outputTokens: 60 }

export const settings = {
  name: "Ada",
  timeZone: "Europe/Athens",
  nudgesEnabled: true,
  nudgeTime: "08:30",
  appearance: { theme: "light", motion: "device", pace: null }
}

/** What `byasking login` is let do. The website's own sign-in may also manage the account. */
export const whoami = {
  learnerId: "learner-1",
  client: "byasking",
  agent: "other",
  scopes: ["tutor:read", "tutor:write"],
  timeZone: "Europe/Athens"
}
export const manager = { ...whoami, scopes: [...whoami.scopes, "tutor:manage"] }

export const token = {
  tokenId: "token-1",
  name: "Laptop",
  agent: "claude_code",
  prefix: "stp_",
  lastFour: "9f3a",
  scopes: ["tutor:read", "tutor:write"],
  createdAt: at,
  expiresAt: null,
  lastUsedAt: at
}

const record = (seq: number, occurredAt: string, event: object) => ({
  seq,
  eventId: `0f0a1f6e-6a39-4c5c-9b53-0d2f3f0a00${10 + seq}`,
  schemaVersion: 1,
  occurredAt: Date.parse(occurredAt),
  recordedAt: Date.parse(occurredAt),
  actor: { client: "claude-code", tokenId: "token-1", agent: "claude_code" },
  event
})

export const events = {
  events: [
    record(1, "2026-12-12T08:50:00Z", {
      _tag: "Enrolled",
      courseId: "meno",
      title: "Plato's Meno",
      version: 1,
      skills: meno.skills.map(({ name, prerequisites, skillId }) => ({ id: skillId, name, prerequisites }))
    }),
    record(2, "2026-12-12T08:55:00Z", { _tag: "SessionStarted", session: "session-0", courseId: "meno" }),
    record(3, "2026-12-12T09:00:00Z", {
      _tag: "CheckRecorded",
      checkId: check.checkId,
      session: "session-0",
      courseId: "meno",
      skillId: "paradox",
      kind: check.kind,
      outcome: check.outcome,
      prompted: false,
      hintCount: 1,
      confidence: null,
      targetLevel: 2,
      timeZone: null,
      misconceptions: check.misconceptions,
      resolvedMisconceptions: [],
      answerRef: null,
      grader: { _tag: "Agent" }
    })
  ],
  nextAfterSeq: null
}

export const shared = {
  courses: [
    {
      courseId: "logic",
      title: "Informal logic",
      description: "Arguments, and how they fail.",
      version: 2,
      skills: 9,
      sources: 1
    }
  ],
  nextAfter: null
}

/** What starting a session for a moment answers, as raising a level does. */
export const started = {
  sessionId: "session-9",
  dueReviews: [],
  focus: null,
  nextStep: null,
  openMisconceptions: [],
  otherAgent: null
}
export const ended = { dueReviews: 0, nextDueAt: null }

/** The shared course by itself, with its skills. */
export const sharedCourse = {
  courseId: "logic",
  title: "Informal logic",
  description: "Arguments, and how they fail.",
  visibility: "public",
  version: 2,
  skills: [{ id: "claim", name: "Claims", prerequisites: [] }],
  publishedAt: at,
  mine: false
}

/** Claude on the web, let in through a browser. */
export const grant = {
  grantId: "grant-1",
  agent: "claude_ai",
  host: "claude.ai",
  scopes: ["tutor:read"],
  lastUsedAt: at
}

/** A Pro plan a third of the way through December's budget. Money is in micro-cents. */
export const plan = {
  plan: "pro",
  status: "active",
  currentPeriodEnd: "2027-01-05T00:00:00.000Z",
  cancelAtPeriodEnd: false,
  manageable: true,
  pays: "platform",
  period: { monthKey: "2026-12", startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2027-01-01T00:00:00.000Z" },
  spend: {
    monthKey: "2026-12",
    usedMicroCents: 150_000_000,
    capMicroCents: 500_000_000,
    percentUsed: 30,
    warningAt80: false,
    exhausted: false,
    byoActive: false
  }
}
