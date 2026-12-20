import { SkillId } from "@tutor/domain"
import type { AuthoredBeat } from "../../studio/beatPayload.ts"
import { ascent, theDen } from "./republicDiagrams.ts"
import { diagramScene } from "./types.ts"

const s = (id: string) => SkillId.make(id)
const words = (text: string) => ({ _tag: "Words" as const, says: { text } })
const at = (place: string) => `Republic ${place}`
const part = (id: string, text: string) => ({ id, text, madeBy: "source" as const })

/** Beats for 514a to 517a: the den, its shadows, the release and the ascent, and the return. */
export const republicBeats: ReadonlyArray<AuthoredBeat> = [
  {
    skillId: s("cave-image"),
    title: "The den and its prisoners",
    says: [
      {
        text: "Socrates asks Glaucon to picture “human beings living in a underground den”, chained so that they see only before them.",
        cite: at("514a")
      },
      {
        text: "Behind them a fire, and before it “a low wall built along the way, like the screen which marionette players have in front of them”.",
        cite: at("514b")
      },
      { text: "Glaucon says, “You have shown me a strange image, and they are strange prisoners.”", cite: at("515a") },
      { text: "Socrates answers: “Like ourselves, I replied”.", cite: at("515a") }
    ],
    ask: words("In your own life, what plays the part of the fire, and who carries the figures along the wall?"),
    scene: diagramScene(theDen),
    pinned: true
  },
  {
    skillId: s("shadows"),
    title: "Shadows taken for the truth",
    says: [
      {
        text: "The prisoners “see only their own shadows, or the shadows of one another, which the fire throws on the opposite wall of the cave”.",
        cite: at("515a")
      },
      { text: "So for them “the truth would be literally nothing but the shadows of the images.”", cite: at("515c") }
    ],
    ask: words("If the prisoners could talk, what would they be naming when they named what they saw?"),
    scene: {
      _tag: "ArgumentMap",
      label: "Why shadows are all the truth they have",
      layout: "converging",
      premises: [
        part("chained", "They are chained from childhood and cannot turn their heads"),
        part("only", "They see only shadows cast by the fire"),
        part("names", "They take the names they give to be names of what is before them")
      ],
      conclusion: {
        ...part("truth", "For them the truth is nothing but the shadows of images"),
        signal: { state: "conflict" as const }
      }
    }
  },
  {
    skillId: s("release"),
    title: "Turned towards the light",
    says: [
      {
        text: "Freed and made to look towards the light, “he will suffer sharp pains; the glare will distress him”.",
        cite: at("515c")
      },
      {
        text: "Shown the objects, “Will he not fancy that the shadows which he formerly saw are truer than the objects which are now shown to him?”",
        cite: at("515d")
      },
      { text: "And above ground, “When he approaches the light his eyes will be dazzled”.", cite: at("516a") }
    ],
    ask: words("Why would the freed prisoner at first prefer the shadows to the things that cast them?"),
    scene: {
      _tag: "ArgumentMap",
      label: "Why the release hurts",
      layout: "chain",
      premises: [
        part("pain", "Turning to the light is painful, and the glare distresses him"),
        part("truer", "He fancies the shadows truer than the objects now shown him"),
        part("refuge", "He turns away to the things he can see")
      ],
      conclusion: {
        ...part("compelled", "He has to be compelled, and dragged up"),
        signal: { state: "attention" as const }
      }
    }
  },
  {
    skillId: s("ascent"),
    title: "The ascent, stage by stage",
    says: [
      {
        text: "He must grow used to the upper world: “first he will see the shadows best, next the reflections of men and other objects in the water, and then the objects themselves”.",
        cite: at("516a")
      },
      { text: "“Last of all he will be able to see the sun”.", cite: at("516b") },
      { text: "Glaucon adds that “he would first see the sun and then reason about him.”", cite: at("516c") }
    ],
    ask: words("Why must the stages come in this order? What would happen if he looked at the sun first?"),
    scene: diagramScene(ascent),
    pinned: true
  },
  {
    skillId: s("return"),
    title: "Going back down",
    says: [
      { text: "Remembering the den, he “would felicitate himself on the change, and pity them”.", cite: at("516c") },
      {
        text: "Back among the shadows, “Men would say of him that up he went and down he came without his eyes”.",
        cite: at("517a")
      },
      {
        text: "And “if any one tried to loose another and lead him up to the light, let them only catch the offender, and they would put him to death.”",
        cite: at("517a")
      }
    ],
    ask: words("Whose death might Plato have in mind, and what does that say about the den?"),
    scene: {
      _tag: "ArgumentMap",
      label: "Why the prisoners would kill their liberator",
      layout: "chain",
      premises: [
        part("blind", "Back in the dark, his eyes are not yet steady"),
        part("ridiculous", "He judges the shadows worse than those who never left"),
        part("ascent-bad", "They conclude it is better not even to think of ascending")
      ],
      conclusion: {
        ...part("death", "Whoever leads another up would be put to death"),
        signal: { state: "conflict" as const }
      }
    }
  }
]
