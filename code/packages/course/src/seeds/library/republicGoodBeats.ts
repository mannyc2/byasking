import { SkillId } from "@tutor/domain"
import type { AuthoredBeat } from "../../studio/beatPayload.ts"
import { dividedLine } from "./republicDiagrams.ts"
import { diagramScene } from "./types.ts"

const s = (id: string) => SkillId.make(id)
const words = (text: string) => ({ _tag: "Words" as const, says: { text } })
const at = (place: string) => `Republic ${place}`
const part = (id: string, text: string) => ({ id, text, madeBy: "source" as const })
const agreed = (id: string, text: string) => ({ ...part(id, text), signal: { state: "agree" as const } })

/** Beats for 517a to 521b: what the allegory stands for, education as turning, and the philosopher's descent. */
export const republicGoodBeats: ReadonlyArray<AuthoredBeat> = [
  {
    skillId: s("divided-line"),
    title: "What the cave stands for",
    says: [
      {
        text: "Socrates ties the image to what came before: “This entire allegory, I said, you may now append, dear Glaucon, to the previous argument”.",
        cite: at("517a-b")
      },
      { text: "“the prison-house is the world of sight, the light of the fire is the sun”.", cite: at("517b") },
      { text: "The way up is “the ascent of the soul into the intellectual world”.", cite: at("517b") },
      {
        text: "And at the top, “the idea of good appears last of all, and is seen only with an effort”.",
        cite: at("517c")
      }
    ],
    ask: words("On the divided line, which stage of the ascent is reasoning, and which is understanding?"),
    scene: diagramScene(dividedLine),
    pinned: true
  },
  {
    skillId: s("conversion"),
    title: "Education as turning the whole soul",
    says: [
      {
        text: "Some say “they can put a knowledge into the soul which was not there before, like sight into blind eyes.”",
        cite: at("518c")
      },
      { text: "But “the power and capacity of learning exists in the soul already”.", cite: at("518c") },
      {
        text: "As the eye turns only with the whole body, “the instrument of knowledge can only by the movement of the whole soul be turned from the world of becoming into that of being”.",
        cite: at("518c")
      },
      {
        text: "Education is “some art which will effect conversion in the easiest and quickest manner”.",
        cite: at("518d")
      }
    ],
    ask: words("How is this like the slave boy in the Meno, and how is it different?"),
    scene: {
      _tag: "ArgumentMap",
      label: "Turning, not putting in",
      layout: "graph",
      premises: [
        {
          ...part("put-in", "Knowledge can be put into the soul, like sight into blind eyes"),
          signal: { state: "conflict" as const }
        },
        part("already", "The power of learning is in the soul already"),
        part("whole", "It turns only as the whole soul turns, from becoming to being")
      ],
      conclusion: agreed("art", "Education is the art of turning the soul the right way"),
      edges: [
        { from: "put-in", to: "art", against: true },
        { from: "already", to: "art" },
        { from: "whole", to: "art" }
      ]
    },
    pinned: true
  },
  {
    skillId: s("descent"),
    title: "Why the philosopher must go back down",
    says: [
      {
        text: "Those who have seen the good may not stay above: “they must be made to descend again among the prisoners in the den”.",
        cite: at("519d")
      },
      {
        text: "Glaucon objects: “But is not this unjust? he said; ought we to give them a worse life, when they might have a better?”",
        cite: at("519d")
      },
      {
        text: "The founders answer: “each of you, when his turn comes, must go down to the general underground abode”.",
        cite: at("520c")
      },
      {
        text: "For “the State in which the rulers are most reluctant to govern is always the best and most quietly governed”.",
        cite: at("520d")
      }
    ],
    ask: words(
      "Is it just to compel someone who has seen the good to go back down and rule? Give the strongest reason on each side."
    ),
    scene: {
      _tag: "ArgumentMap",
      label: "The case for the descent",
      layout: "converging",
      premises: [
        part("debt", "The State made them philosophers, to be its benefactors"),
        part("see", "Once used to the dark, they see the images ten thousand times better"),
        part("reluctant", "Rulers who are reluctant to rule govern best")
      ],
      conclusion: agreed("go-down", "Each in turn must go down and rule"),
      additions: [
        {
          under: "go-down",
          part: {
            ...part("unjust", "Glaucon: is it not unjust to give them a worse life?"),
            signal: { state: "conflict" as const }
          }
        }
      ]
    }
  }
]
