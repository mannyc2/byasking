import { SkillId } from "@tutor/domain"
import type { AuthoredBeat } from "../../studio/beatPayload.ts"
import { masterArts } from "./ethicsDiagrams.ts"
import { diagramScene } from "./types.ts"

const s = (id: string) => SkillId.make(id)
const words = (text: string) => ({ _tag: "Words" as const, says: { text } })
const at = (place: string) => `Nicomachean Ethics ${place}`
const part = (id: string, text: string) => ({ id, text, madeBy: "source" as const })
const agreed = (id: string, text: string) => ({ ...part(id, text), signal: { state: "agree" as const } })
const struck = (id: string, text: string) => ({ ...part(id, text), signal: { state: "conflict" as const } })

/** Beats for Book I, each sentence cited by Bekker number and checked against Ross's words. */
export const ethicsBeats: ReadonlyArray<AuthoredBeat> = [
  {
    skillId: s("ends"),
    title: "Every art aims at some good",
    says: [
      {
        text: "The Ethics opens with a claim about everything we do: each art and inquiry “is thought to aim at some good”.",
        cite: at("1094a1")
      },
      {
        text: "But ends differ: “some are activities, others are products apart from the activities that produce them.”",
        cite: at("1094a1")
      },
      {
        text: "Where there is a product, “it is the nature of the products to be better than the activities.”",
        cite: at("1094a1")
      }
    ],
    ask: words("Name an art whose end is a product, and one whose end is the activity itself."),
    scene: {
      _tag: "ArgumentMap",
      label: "Two kinds of end",
      layout: "graph",
      premises: [part("medicine", "Medicine aims at health"), part("shipbuilding", "Shipbuilding aims at a vessel")],
      conclusion: agreed("aim", "Every art and inquiry aims at some good")
    }
  },
  {
    skillId: s("master-arts"),
    title: "The arts fall under one another",
    says: [
      {
        text: "Bridle-making falls under riding, and riding under strategy, and “the ends of the master arts are to be preferred to all the subordinate ends”.",
        cite: at("1094a9")
      },
      { text: "The reason: “it is for the sake of the former that the latter are pursued.”", cite: at("1094a9") }
    ],
    ask: words(
      "If the end of strategy is victory, what does riding serve, and why does that make strategy's end the better one?"
    ),
    scene: diagramScene(masterArts)
  },
  {
    skillId: s("chief-good"),
    title: "Why there must be a chief good",
    says: [
      {
        text: "Suppose there is an end “which we desire for its own sake”, and everything else for the sake of it: then “clearly this must be the good and the chief good.”",
        cite: at("1094a18")
      },
      {
        text: "Otherwise “the process would go on to infinity, so that our desire would be empty and vain”.",
        cite: at("1094a18")
      },
      { text: "Knowing it would help, “like archers who have a mark to aim at”.", cite: at("1094a18") }
    ],
    ask: words("Why can't every end we pursue be chosen for the sake of some further end?"),
    scene: {
      _tag: "ArgumentMap",
      label: "The argument for a chief good",
      layout: "converging",
      premises: [
        part("own-sake", "There is some end we desire for its own sake"),
        part("for-this", "Everything else is desired for the sake of it"),
        struck("regress", "If everything were chosen for something else, desire would be empty and vain")
      ],
      conclusion: agreed("chief", "This end is the good and the chief good"),
      edges: [
        { from: "own-sake", to: "chief" },
        { from: "for-this", to: "chief" },
        { from: "regress", to: "chief", words: "ruled out", against: true }
      ]
    },
    pinned: true
  },
  {
    skillId: s("politics"),
    title: "Politics, the master art",
    says: [
      {
        text: "Politics is the master art, since “it is this that ordains which of the sciences should be studied in a state”.",
        cite: at("1094a27")
      },
      {
        text: "And since it uses the rest, “the end of this science must include those of the others, so that this end must be the good for man.”",
        cite: at("1094b4")
      }
    ],
    ask: words("What would have to be true of strategy for its end to be the good for man instead?"),
    scene: {
      _tag: "ArgumentMap",
      label: "Why politics aims at the good for man",
      layout: "converging",
      premises: [
        part("ordains", "Politics ordains which sciences are studied, and by whom"),
        part("uses", "Politics uses the rest of the sciences"),
        part("legislates", "Politics legislates what we are to do and abstain from")
      ],
      conclusion: agreed("good-for-man", "The end of politics includes the others: the good for man")
    }
  },
  {
    skillId: s("precision"),
    title: "As much precision as the subject admits",
    says: [
      {
        text: "Aristotle warns that “precision is not to be sought for alike in all discussions”.",
        cite: at("1094b11")
      },
      {
        text: "In his words, “it is the mark of an educated man to look for precision in each class of things just so far as the nature of the subject admits”.",
        cite: at("1094b22")
      }
    ],
    ask: words(
      "Why would it be foolish to demand proofs from a rhetorician, or accept probable reasoning from a mathematician?"
    ),
    scene: {
      _tag: "ArgumentMap",
      label: "Why ethics is an outline",
      layout: "chain",
      premises: [
        part("variety", "Fine and just actions admit of much variety and fluctuation of opinion"),
        part("goods", "Goods harm many people too: some are undone by wealth, others by courage")
      ],
      conclusion: agreed("outline", "Ask of each subject only the precision its nature admits")
    }
  }
]
