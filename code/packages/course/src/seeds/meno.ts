import { Effect } from "effect"
import { CourseId, type LearnerId, SkillId, type SkillSeed } from "@tutor/domain"
import type { NewSource } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { BeatCheck } from "../beatCheck.ts"

/**
 * Plato's Meno, 80d to 82e, in Benjamin Jowett's translation: Project Gutenberg's ebook 1643, word for word. Gutenberg
 * leaves Stephanus's page marks out. They are put back here where the Greek has them.
 */
const MENO_80D_82E = `
[80d] And now I know not what virtue is, and you seem to be in the same case, although you did once perhaps know
before you touched me. However, I have no objection to join with you in the enquiry.

MENO: And how will you enquire, Socrates, into that which you do not know? What will you put forth as the subject of
enquiry? And if you find what you want, how will you ever know that this is the thing which you did not know?

[80e] SOCRATES: I know, Meno, what you mean; but just see what a tiresome dispute you are introducing. You argue that
a man cannot enquire either about that which he knows, or about that which he does not know; for if he knows, he has
no need to enquire; and if not, he cannot; for he does not know the very subject about which he is to enquire (Compare
Aristot. Post. Anal.).

[81a] MENO: Well, Socrates, and is not the argument sound?

SOCRATES: I think not.

MENO: Why not?

SOCRATES: I will tell you why: I have heard from certain wise men and women who spoke of things divine that--

MENO: What did they say?

SOCRATES: They spoke of a glorious truth, as I conceive.

MENO: What was it? and who were they?

SOCRATES: Some of them were priests and priestesses, who had studied how they might be able to give a reason of their
profession: [81b] there have been poets also, who spoke of these things by inspiration, like Pindar, and many others
who were inspired. And they say--mark, now, and see whether their words are true--they say that the soul of man is
immortal, and at one time has an end, which is termed dying, and at another time is born again, but is never
destroyed. And the moral is, that a man ought to live always in perfect holiness. 'For in the ninth year Persephone
sends the souls of those from whom she has received the penalty of ancient crime back again from beneath into the
light of the sun above, [81c] and these are they who become noble kings and mighty men and great in wisdom and are
called saintly heroes in after ages.' The soul, then, as being immortal, and having been born again many times, and
having seen all things that exist, whether in this world or in the world below, has knowledge of them all; and it is
no wonder that she should be able to call to remembrance all that she ever knew about virtue, and about everything;
[81d] for as all nature is akin, and the soul has learned all things; there is no difficulty in her eliciting or as
men say learning, out of a single recollection all the rest, if a man is strenuous and does not faint; for all enquiry
and all learning is but recollection. And therefore we ought not to listen to this sophistical argument about the
impossibility of enquiry: for it will make us idle; and is sweet only to the sluggard; but the other saying [81e] will
make us active and inquisitive. In that confiding, I will gladly enquire with you into the nature of virtue.

MENO: Yes, Socrates; but what do you mean by saying that we do not learn, and that what we call learning is only a
process of recollection? Can you teach me how this is?

SOCRATES: I told you, Meno, just now that you were a rogue, and [82a] now you ask whether I can teach you, when I am
saying that there is no teaching, but only recollection; and thus you imagine that you will involve me in a
contradiction.

MENO: Indeed, Socrates, I protest that I had no such intention. I only asked the question from habit; but if you can
prove to me that what you say is true, I wish that you would.

SOCRATES: It will be no easy matter, but I will try to please you to the utmost of my power. Suppose that you call one
of your numerous [82b] attendants, that I may demonstrate on him.

MENO: Certainly. Come hither, boy.

SOCRATES: He is Greek, and speaks Greek, does he not?

MENO: Yes, indeed; he was born in the house.

SOCRATES: Attend now to the questions which I ask him, and observe whether he learns of me or only remembers.

MENO: I will.

SOCRATES: Tell me, boy, do you know that a figure like this is a square?

BOY: I do.

[82c] SOCRATES: And you know that a square figure has these four lines equal?

BOY: Certainly.

SOCRATES: And these lines which I have drawn through the middle of the square are also equal?

BOY: Yes.

SOCRATES: A square may be of any size?

BOY: Certainly.

SOCRATES: And if one side of the figure be of two feet, and the other side be of two feet, how much will the whole be?
Let me explain: if in one direction the space was of two feet, and in the other direction of one foot, the whole would
be of two feet taken once?

[82d] BOY: Yes.

SOCRATES: But since this side is also of two feet, there are twice two feet?

BOY: There are.

SOCRATES: Then the square is of twice two feet?

BOY: Yes.

SOCRATES: And how many are twice two feet? count and tell me.

BOY: Four, Socrates.

SOCRATES: And might there not be another square twice as large as this, and having like this the lines equal?

BOY: Yes.

SOCRATES: And of how many feet will that be?

BOY: Of eight feet.

SOCRATES: And now try and tell me the length of the line which forms the side [82e] of that double square: this is two
feet--what will that be?

BOY: Clearly, Socrates, it will be double.

SOCRATES: Do you observe, Meno, that I am not teaching the boy anything, but only asking him questions; and now he
fancies that he knows how long a line is necessary in order to produce a figure of eight square feet; does he not?

MENO: Yes.

SOCRATES: And does he really know?

MENO: Certainly not.

SOCRATES: He only guesses that because the square is double, the line is double.

MENO: True.

SOCRATES: Observe him while he recalls the steps in regular order.
`

const skill = (id: string, name: string, ...prerequisites: ReadonlyArray<string>): SkillSeed => ({
  id: SkillId.make(id),
  name,
  prerequisites: prerequisites.map((one) => SkillId.make(one))
})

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
