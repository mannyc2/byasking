import { Effect } from "effect"
import { CourseId, type LearnerId, SkillId } from "@tutor/domain"
import type { NewSource } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { BeatCheck } from "../src/beatCheck.ts"
import { skill } from "../src/seeds/library/types.ts"
import { MENO_70A_86C } from "../src/seeds/texts/menoText.ts"

/** The library's Meno from 80d to 82e: Meno's paradox, recollection, and the boy's first answer. */
const MENO_80D_82E = MENO_70A_86C.slice(MENO_70A_86C.indexOf("[80d]"), MENO_70A_86C.indexOf("[83a]"))

export const MENO_COURSE = {
  courseId: CourseId.make("plato-meno"),
  title: "Plato's Meno",
  description: "Can you look for something you don't know? Meno's paradox, recollection, and the boy with the square.",
  skills: [
    skill("menos-paradox", "State Meno's paradox about enquiry"),
    skill("recollection", "Explain learning as recollection", "menos-paradox"),
    skill("use-of-the-myth", "Say what the story of the soul is for", "recollection"),
    skill("the-double-square", "Follow the boy's first answer about the double square", "recollection"),
    skill("thinking-you-know", "Tell knowing from thinking you know", "menos-paradox", "the-double-square")
  ]
}

/** The text is out of copyright everywhere: Jowett died in 1893. */
export const MENO_SOURCE = {
  title: "Meno",
  edition: "Project Gutenberg, ebook 1643",
  translator: "Benjamin Jowett",
  licence: "Public domain",
  referenceScheme: "stephanus",
  text: MENO_80D_82E,
  includeOriginal: false,
  originalText: null
} satisfies Omit<NewSource, "courseId" | "owner">

/** A first beat to show for {@link MENO_COURSE}, and an example of how a beat cites. */
export const MENO_BEAT = {
  skillId: SkillId.make("menos-paradox"),
  title: "Is looking for an answer pointless?",
  text:
    "Meno asks Socrates, “how will you enquire, Socrates, into that which you do not know?” [[Meno 80d]]\n\n" +
    "Socrates puts it as a choice. If someone knows a thing, “he has no need to enquire; and if not, he cannot” " +
    "[[Meno 80e]]. Which half of that would you give up first, and why?"
}

/** Puts the course in the catalogue for everyone, with its text and a checked beat. Doing it again changes nothing. */
export const seedMeno = Effect.fn("seedMeno")(function* (owner: LearnerId) {
  const store = yield* CourseStore
  const { courseId, description } = MENO_COURSE
  yield* store.createSharedCourse({ ...MENO_COURSE, owner })
  const { source } = yield* store.addSource({ ...MENO_SOURCE, courseId, owner })
  const { skillId, text, title } = MENO_BEAT
  const refs = yield* BeatCheck.use((check) => check.check({ courseId, viewer: owner, text }))
  yield* store.saveBeat({ courseId, owner, skillId, title, refs, payload: { text }, pinned: true })
  const terms = { visibility: "public", rightsConfirmed: true, description, summary: "The first version." } as const
  const course = yield* store.publishCourse({ ...terms, courseId, owner })
  return { course, source }
})
