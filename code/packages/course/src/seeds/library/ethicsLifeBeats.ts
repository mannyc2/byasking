import { SkillId } from "@tutor/domain"
import type { AuthoredBeat } from "../../studio/beatPayload.ts"
import { kindsOfLife } from "./ethicsDiagrams.ts"
import { diagramScene } from "./types.ts"

const s = (id: string) => SkillId.make(id)
const words = (text: string) => ({ _tag: "Words" as const, says: { text } })
const at = (place: string) => `Nicomachean Ethics ${place}`
const part = (id: string, text: string) => ({ id, text, madeBy: "source" as const })
const agreed = (id: string, text: string) => ({ ...part(id, text), signal: { state: "agree" as const } })
const struck = (id: string, text: string) => ({ ...part(id, text), signal: { state: "conflict" as const } })

/** Beats from the three lives to the definition of happiness, cited by Bekker number. */
export const ethicsLifeBeats: ReadonlyArray<AuthoredBeat> = [
  {
    skillId: s("three-lives"),
    title: "Three lives, and what each takes happiness to be",
    says: [
      {
        text: "“For there are, we may say, three prominent types of life”: enjoyment, the political, and the contemplative.",
        cite: at("1095b17")
      },
      {
        text: "The many identify happiness with pleasure, “preferring a life suitable to beasts”.",
        cite: at("1095b19")
      },
      {
        text: "Honour “seems too superficial to be what we are looking for”, since it depends on those who bestow it.",
        cite: at("1095b22")
      },
      { text: "Even virtue falls short, since it “seems actually compatible with being asleep”.", cite: at("1095b31") },
      { text: "“Third comes the contemplative life, which we shall consider later.”", cite: at("1096a4") }
    ],
    ask: words("What does honour lack that the chief good must have?"),
    scene: {
      _tag: "ArgumentMap",
      label: "The candidates for happiness",
      layout: "graph",
      premises: [
        struck("pleasure", "Pleasure: a life suitable to beasts"),
        struck("honour", "Honour: depends on those who bestow it"),
        struck("virtue", "Virtue: compatible with being asleep, or with the greatest misfortunes")
      ],
      conclusion: part("proper", "The good must be proper to a man and not easily taken from him"),
      edges: [
        { from: "pleasure", to: "proper", against: true },
        { from: "honour", to: "proper", against: true },
        { from: "virtue", to: "proper", against: true }
      ]
    }
  },
  {
    skillId: s("final-good"),
    title: "Final and self-sufficient",
    says: [
      {
        text: "Some ends are chosen for others, so “clearly not all ends are final ends; but the chief good is evidently something final.”",
        cite: at("1097a24")
      },
      { text: "Happiness we choose “always for self and never for the sake of something else”.", cite: at("1097a34") },
      {
        text: "And it is self-sufficient: what “when isolated makes life desirable and lacking in nothing”.",
        cite: at("1097b6")
      },
      {
        text: "“Happiness, then, is something final and self-sufficient, and is the end of action.”",
        cite: at("1097b20")
      }
    ],
    ask: words("We choose honour for itself too. Why doesn't that make honour final without qualification?"),
    scene: {
      _tag: "ArgumentMap",
      label: "Happiness passes both tests",
      layout: "converging",
      premises: [
        part("itself", "Happiness is chosen always for itself and never for anything else"),
        part("others", "Honour, pleasure, reason and virtue are chosen also for the sake of happiness"),
        part("isolated", "Happiness, on its own, makes life lacking in nothing")
      ],
      conclusion: agreed("final", "Happiness is final and self-sufficient, the end of action")
    }
  },
  {
    skillId: s("function-argument"),
    title: "The function argument",
    says: [
      {
        text: "A clearer account of happiness “might perhaps be given, if we could first ascertain the function of man.”",
        cite: at("1097b24")
      },
      {
        text: "If “the carpenter, then, and the tanner” have functions, is man born without one?",
        cite: at("1097b28")
      },
      {
        text: "Perception is no answer, since it is “common even to the horse, the ox, and every animal.”",
        cite: at("1097b33")
      },
      {
        text: "“There remains, then, an active life of the element that has a rational principle”.",
        cite: at("1098a3")
      },
      { text: "So “human good turns out to be activity of soul in accordance with virtue”.", cite: at("1098a16") }
    ],
    ask: words("The argument moves from what is peculiar to man to what is good for man. Is that step safe?"),
    scene: {
      _tag: "ArgumentMap",
      label: "From function to the human good",
      layout: "chain",
      premises: [
        part("crafts", "For a flute-player or a sculptor, the good is in the function"),
        part("has-one", "Eye, hand and foot have functions, so man has one too"),
        part("peculiar", "Nutrition is shared with plants and perception with animals"),
        part("rational", "What remains is an active life of the rational element"),
        part("well", "A good man performs that function well, in accordance with virtue")
      ],
      conclusion: agreed("human-good", "Human good is activity of soul in accordance with virtue")
    },
    pinned: true
  },
  {
    skillId: s("function-argument"),
    title: "What is peculiar to man",
    says: [
      {
        text: "“Life seems to be common even to plants, but we are seeking what is peculiar to man.”",
        cite: at("1097b33")
      },
      {
        text: "So Aristotle will “exclude, therefore, the life of nutrition and growth”, and then perception.",
        cite: at("1097b33")
      }
    ],
    ask: words("Why must the function be peculiar to man, rather than just something man does?"),
    scene: diagramScene(kindsOfLife)
  },
  {
    skillId: s("eudaimonia"),
    title: "Happiness takes a complete life",
    says: [
      {
        text: "Human good is activity in accordance with virtue, “and if there are more than one virtue, in accordance with the best and most complete.”",
        cite: at("1098a16")
      },
      {
        text: "And it takes a whole life: “For one swallow does not make a summer, nor does one day”.",
        cite: at("1098a18")
      },
      { text: "Aristotle calls this a sketch: “Let this serve as an outline of the good”.", cite: at("1098a20") }
    ],
    ask: words("Why couldn't one day of excellent activity make someone happy?"),
    scene: {
      _tag: "ArgumentMap",
      label: "The definition and its rider",
      layout: "chain",
      premises: [part("activity", "Activity of soul in accordance with the best and most complete virtue")],
      conclusion: agreed("complete", "In a complete life: one swallow does not make a summer")
    }
  }
]
