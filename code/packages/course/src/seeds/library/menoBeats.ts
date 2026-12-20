import { SkillId } from "@tutor/domain"
import type { AuthoredBeat } from "../../studio/beatPayload.ts"

const s = (id: string) => SkillId.make(id)
const words = (text: string) => ({ _tag: "Words" as const, says: { text } })
const at = (place: string) => `Meno ${place}`
const part = (id: string, text: string) => ({ id, text, madeBy: "source" as const })
const agreed = (id: string, text: string) => ({ ...part(id, text), signal: { state: "agree" as const } })
const struck = (id: string, text: string) => ({ ...part(id, text), signal: { state: "conflict" as const } })

/** Beats for 70a to 81e: the search for one definition of virtue, Meno's paradox, and recollection. */
export const menoBeats: ReadonlyArray<AuthoredBeat> = [
  {
    skillId: s("definitions"),
    title: "One virtue, not a swarm",
    says: [
      {
        text: "Socrates won't ask whether virtue can be taught until he knows what it is: “when I do not know the 'quid' of anything how can I know the 'quale'?”",
        cite: at("71b")
      },
      {
        text: "Meno answers with a virtue for each kind of person, and Socrates complains: “When I ask you for one virtue, you present me with a swarm of them”.",
        cite: at("72a")
      },
      {
        text: "As bees are all alike as bees, so the virtues “have all a common nature which makes them virtues”.",
        cite: at("72c")
      }
    ],
    ask: words("Name something else that comes in many kinds but is one thing. What do all its kinds share?"),
    scene: {
      _tag: "ArgumentMap",
      label: "What Socrates asks for",
      layout: "converging",
      premises: [
        struck("swarm", "Meno lists a virtue for a man, a woman, a child and a slave"),
        part("bees", "Bees of many kinds do not differ as bees"),
        part("common", "The virtues, however many, have one common nature")
      ],
      conclusion: agreed("one", "Say what that one nature is"),
      edges: [
        { from: "swarm", to: "one", against: true, words: "not an answer" },
        { from: "bees", to: "common", words: "likewise" },
        { from: "common", to: "one" }
      ]
    }
  },
  {
    skillId: s("refutation"),
    title: "Testing a definition against a case",
    says: [
      { text: "Meno's first single answer: “virtue is the power of governing mankind.”", cite: at("73c") },
      {
        text: "Socrates tests it on a case: “Can the child govern his father, or the slave his master”?",
        cite: at("73d")
      },
      { text: "And he asks for a qualification: “but do you not add 'justly and not unjustly'?”", cite: at("73d") },
      {
        text: "Meno tries again: “Virtue is the desire of things honourable and the power of attaining them.”",
        cite: at("77b")
      }
    ],
    ask: words(
      "Find a case that the second definition, the desire of honourable things and the power to attain them, gets wrong."
    ),
    scene: {
      _tag: "ArgumentMap",
      label: "A counterexample to the first definition",
      layout: "graph",
      premises: [
        struck("governing", "Virtue is the power of governing mankind"),
        part("child", "A child cannot govern his father, nor a slave his master"),
        part("justly", "Governing unjustly is not virtue either")
      ],
      conclusion: part("fails", "The definition leaves out some virtue and lets in some vice"),
      edges: [
        { from: "child", to: "governing", against: true },
        { from: "justly", to: "governing", against: true },
        { from: "governing", to: "fails" }
      ]
    }
  },
  {
    skillId: s("paradox"),
    title: "Meno's paradox",
    says: [
      {
        text: "Numbed by refutation, Meno calls Socrates “very like the flat torpedo fish, who torpifies those who come near him”.",
        cite: at("80a")
      },
      { text: "Then he asks: “And how will you enquire, Socrates, into that which you do not know?”", cite: at("80d") },
      {
        text: "Socrates puts the dilemma sharply: “for if he knows, he has no need to enquire; and if not, he cannot”.",
        cite: at("80e")
      }
    ],
    ask: words("Which step of the dilemma would you deny, and what would you put in its place?"),
    scene: {
      _tag: "ArgumentMap",
      label: "The paradox of enquiry",
      layout: "converging",
      premises: [
        part("either", "Either a man knows what he seeks, or he does not"),
        part("knows", "If he knows it, he has no need to enquire"),
        part("not", "If he does not, he cannot know what to look for, or know it when he finds it")
      ],
      conclusion: { ...part("impossible", "So enquiry is impossible"), signal: { state: "attention" as const } }
    },
    pinned: true
  },
  {
    skillId: s("recollection"),
    title: "Learning as recollection",
    says: [
      {
        text: "Socrates answers with what priests and poets say: “The soul, then, as being immortal, and having been born again many times”, has seen all things.",
        cite: at("81c")
      },
      { text: "So, he says, “all enquiry and all learning is but recollection.”", cite: at("81d") },
      {
        text: "The paradox is to be refused because “it will make us idle; and is sweet only to the sluggard”.",
        cite: at("81d")
      }
    ],
    ask: words("Does recollection answer the paradox, or only move it back to an earlier life?"),
    scene: {
      _tag: "ArgumentMap",
      label: "Why learning is recollection",
      layout: "converging",
      premises: [
        part("immortal", "The soul is immortal and has been born many times"),
        part("seen", "It has seen all things, in this world and below"),
        part("akin", "All nature is akin, so one thing recalled leads to the rest")
      ],
      conclusion: agreed("recollect", "All enquiry and all learning is recollection"),
      additions: [{ under: "recollect", part: part("active", "This makes us active and inquisitive, not idle") }]
    },
    pinned: true
  }
]
