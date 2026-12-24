/**
 * The dev server's stand-in for what pages ask the model, so they can be clicked through: it plans every course the same
 * way, adds the skill a message asks for, and reads a text's own "Title:" and "Translated by" lines. It understands
 * nothing else.
 */
import { Option, Schema } from "effect"

const STAND_IN = "(This is the dev server's stand-in for the model.)"

/** The one part of a Messages API request that is ours: the first message's text, a brief in JSON. */
const Request = Schema.fromJsonString(
  Schema.Struct({
    messages: Schema.NonEmptyArray(
      Schema.Struct({ content: Schema.NonEmptyArray(Schema.Struct({ text: Schema.String })) })
    )
  })
)
const briefOf = (body: string) =>
  Option.map(Schema.decodeOption(Request)(body), ({ messages: [{ content }] }) => content[0].text)

const MapBrief = Schema.fromJsonString(
  Schema.Struct({
    map: Schema.Array(Schema.Struct({ id: Schema.String, name: Schema.String })),
    message: Schema.String
  })
)
const TextBrief = Schema.fromJsonString(Schema.Struct({ fileName: Schema.String, opening: Schema.String }))

const GoalBrief = Schema.fromJsonString(Schema.Struct({ goal: Schema.String }))

/** A plan that fits any goal: the same seven steps, two of which can be learnt in either order. */
const plan = ({ goal }: typeof GoalBrief.Type) => ({
  title: goal.replace(/[\s.!?]+$/u, "").slice(0, 60),
  skills: [
    { id: "goal", name: "Say what you want to be able to do, and why", prerequisites: [] },
    { id: "words", name: "Explain the main words in your own words", prerequisites: ["goal"] },
    { id: "example", name: "Follow a worked example step by step", prerequisites: ["words"] },
    { id: "simple", name: "Solve a simple case without help", prerequisites: ["example"] },
    { id: "mistakes", name: "Spot the usual mistakes in someone else's work", prerequisites: ["example"] },
    { id: "harder", name: "Solve a harder case and explain each step", prerequisites: ["simple", "mistakes"] },
    { id: "own", name: "Use it on something of your own", prerequisites: ["harder"] }
  ]
})

/** What a message asks to add: the words after "add a skill about". None when it asks for nothing new. */
const wanted = (message: string): string | undefined => {
  const asked = /\b(?:add|new skill)\b(.*)/isu.exec(message)?.[1]
  if (asked === undefined) return undefined
  const name = asked
    .replace(/^\s*(?:(?:a|an|another|one|new|more|skill|step|about|on|for|called|named|that|to|teaches)\b\s*)*/iu, "")
    .replace(/[\s.!?"]+$/u, "")
    .replace(/\s+/gu, " ")
    .slice(0, 80)
  return name === "" ? "Try a new case" : `${name.slice(0, 1).toUpperCase()}${name.slice(1)}`
}

/** An id made of the name that the map doesn't have yet. */
const freshId = (name: string, taken: ReadonlySet<string>): string => {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/gu, "-")
      .replace(/^-+/u, "")
      .slice(0, 40)
      .replace(/-+$/u, "") || "skill"
  let id = base
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
  return id
}

const proposal = ({ map, message }: typeof MapBrief.Type) => {
  const name = wanted(message)
  const last = map.at(-1)
  if (name === undefined) {
    return { say: `This map has ${map.length} skills. Ask me to add one to see it drawn. ${STAND_IN}`, changes: [] }
  }
  const skillId = freshId(name, new Set(map.map(({ id }) => id)))
  return {
    say: `I'd add "${name}" at the end${last === undefined ? "" : `, building on "${last.name}"`}. ${STAND_IN}`,
    changes: [
      {
        _tag: "AddSkill",
        skillId,
        name,
        prerequisites: last === undefined ? [] : [last.id],
        after: last === undefined ? null : last.id
      }
    ]
  }
}

/** The rest of the first line that starts with one of these words, as a title page or Project Gutenberg writes it. */
const lineOf = (opening: string, starts: string) =>
  new RegExp(`^[ \\t]*(?:${starts})[ \\t]*:?[ \\t]+(.+)$`, "imu").exec(opening)?.[1]?.trim() ?? ""

const description = ({ opening }: typeof TextBrief.Type) => ({
  title: lineOf(opening, "title") || (opening.trim().split("\n")[0] ?? "").trim().slice(0, 120),
  author: lineOf(opening, "author|by"),
  translator: lineOf(opening, "translator|translated by"),
  edition: lineOf(opening, "edition"),
  licence: lineOf(opening, "licen[cs]e") || (/\bpublic domain\b/iu.exec(opening)?.[0] ?? "")
})

/** The model's answer to a question from a page, as JSON text. None for any other call. */
export const authorReply = (body: string): Option.Option<string> => {
  if (body.includes("You plan a course for one learner")) {
    return Option.map(Option.flatMap(briefOf(body), Schema.decodeUnknownOption(GoalBrief)), (brief) =>
      JSON.stringify(plan(brief))
    )
  }
  if (body.includes("You help an author shape the skill map")) {
    return Option.map(Option.flatMap(briefOf(body), Schema.decodeUnknownOption(MapBrief)), (brief) =>
      JSON.stringify(proposal(brief))
    )
  }
  if (body.includes("You catalogue a text")) {
    return Option.map(Option.flatMap(briefOf(body), Schema.decodeUnknownOption(TextBrief)), (brief) =>
      JSON.stringify(description(brief))
    )
  }
  return Option.none()
}
