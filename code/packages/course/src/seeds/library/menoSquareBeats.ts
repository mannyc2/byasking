import { SkillId } from "@tutor/domain"
import type { AuthoredBeat } from "../../studio/beatPayload.ts"
import { boyAnswers, diagonalSquare } from "./menoDiagrams.ts"
import { diagramScene } from "./types.ts"

const s = (id: string) => SkillId.make(id)
const words = (text: string) => ({ _tag: "Words" as const, says: { text } })
const at = (place: string) => `Meno ${place}`
const part = (id: string, text: string) => ({ id, text, madeBy: "source" as const })

/** Beats for 82a to 86c: the boy and the square, perplexity, true notions, and the return to Meno's question. */
export const menoSquareBeats: ReadonlyArray<AuthoredBeat> = [
  {
    skillId: s("doubling"),
    title: "The boy doubles the side",
    says: [
      {
        text: "Socrates sets the test: “Attend now to the questions which I ask him, and observe whether he learns of me or only remembers.”",
        cite: at("82b")
      },
      {
        text: "Asked for the side of a square of eight feet, the boy is sure: “Clearly, Socrates, it will be double.”",
        cite: at("82e")
      },
      {
        text: "Drawn out, “the double line, boy, has given a space, not twice, but four times as much.”",
        cite: at("83c")
      },
      { text: "Three feet fails too: “Then the figure of eight is not made out of a line of three?”", cite: at("83e") }
    ],
    ask: {
      _tag: "Choice",
      says: { text: "A square of eight feet is wanted. Which side gives it?" },
      choices: [
        { value: "four", label: "Four feet" },
        { value: "three", label: "Three feet" },
        { value: "diagonal", label: "The diagonal of the square of four feet" },
        { value: "none", label: "No line can", detail: "Two is too short and three too long." }
      ]
    },
    scene: diagramScene(boyAnswers),
    pinned: true
  },
  {
    skillId: s("perplexity"),
    title: "Better off for the torpedo's shock",
    says: [
      { text: "At first the boy “thought that he knew, and answered confidently as if he knew”.", cite: at("84a") },
      { text: "But “now he has a difficulty, and neither knows nor fancies that he knows.”", cite: at("84b") },
      {
        text: "Socrates asks: “If we have made him doubt, and given him the 'torpedo's shock,' have we done him any harm?”",
        cite: at("84b")
      },
      { text: "Meno agrees he was “the better for the torpedo's touch”.", cite: at("84c") }
    ],
    ask: words("Why would the boy never have looked for the answer while he thought he had it?"),
    scene: {
      _tag: "ArgumentMap",
      label: "Why perplexity helps",
      layout: "chain",
      premises: [
        {
          ...part("confident", "He thought he knew, and answered confidently"),
          signal: { state: "conflict" as const }
        },
        { ...part("difficulty", "Now he knows that he does not know"), signal: { state: "attention" as const } },
        part("wish", "Now he wishes to remedy his ignorance")
      ],
      conclusion: { ...part("better", "He is better off for the torpedo's shock"), signal: { state: "agree" as const } }
    }
  },
  {
    skillId: s("diagonal"),
    title: "The square on the diagonal",
    says: [
      {
        text: "Socrates draws four squares of four feet: “Suppose that we fill up the vacant corner?”",
        cite: at("84d")
      },
      {
        text: "Lines from corner to corner cut each in two: “Has not each interior line cut off half of the four spaces?”",
        cite: at("85a")
      },
      {
        text: "The figure they enclose is eight feet, on “the line which the learned call the diagonal.”",
        cite: at("85b")
      },
      { text: "So the boy affirms “that the double space is the square of the diagonal”.", cite: at("85b") }
    ],
    ask: words("If the first square had a side of three feet, what line would be the side of its double?"),
    scene: diagramScene(diagonalSquare),
    pinned: true
  },
  {
    skillId: s("true-opinion"),
    title: "True notions, stirred up as in a dream",
    says: [
      {
        text: "The boy did not know, and yet “he who does not know may still have true notions of that which he does not know”.",
        cite: at("85c")
      },
      { text: "Those notions “have just been stirred up in him, as in a dream”.", cite: at("85c") },
      {
        text: "Asked often enough, he will know, and “this spontaneous recovery of knowledge in him is recollection”.",
        cite: at("85d")
      }
    ],
    ask: words("What would turn the boy's true notions about the diagonal into knowledge?"),
    scene: {
      _tag: "Passage",
      label: "From true notions to knowledge",
      source: "Meno",
      units: [
        {
          ref: "85c",
          text: "SOCRATES: Then he who does not know may still have true notions of that which he does not know? MENO: He has. SOCRATES: And at present these notions have just been stirred up in him, as in a dream; but if he were frequently asked the same questions, in different forms,"
        },
        {
          ref: "85d",
          text: "he would know as well as any one at last? MENO: I dare say. SOCRATES: Without any one teaching him he will recover his knowledge for himself, if he is only asked questions? MENO: Yes. SOCRATES: And this spontaneous recovery of knowledge in him is recollection?"
        }
      ],
      phrases: [
        { ref: "85c", words: "true notions", signal: { link: "link1" } },
        { ref: "85d", words: "recover his knowledge for himself", signal: { link: "link1" } }
      ]
    }
  },
  {
    skillId: s("hypothesis"),
    title: "Enquiring without knowing first",
    says: [
      {
        text: "Whatever else is doubtful, “we shall be better and braver and less helpless if we think that we ought to enquire”.",
        cite: at("86b")
      },
      { text: "They agree “that a man should enquire about that which he does not know”.", cite: at("86c") },
      {
        text: "But Meno would “much rather return to my original question”, whether virtue can be taught.",
        cite: at("86c")
      },
      { text: "From 86e Socrates takes that question up by hypothesis, as geometers do, where this reading stops." }
    ],
    ask: words("How could you enquire whether virtue can be taught while still not knowing what virtue is?"),
    scene: {
      _tag: "ArgumentMap",
      label: "Back to Meno's question",
      layout: "converging",
      premises: [
        part("enquire", "We ought to enquire into what we do not know"),
        part("question", "Meno still asks whether virtue can be taught"),
        part("unknown", "What virtue is has not been found")
      ],
      conclusion: {
        id: "hypothesis",
        text: "Ask what would follow if virtue were knowledge",
        madeBy: "tutor",
        why: "This is where the dialogue goes next, at 87b, just past this reading.",
        signal: { state: "attention" as const }
      }
    }
  }
]
