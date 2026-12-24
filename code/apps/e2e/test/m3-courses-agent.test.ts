import { Effect } from "effect"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { BeatCheck } from "@tutor/course"
import { MENO_SOURCE } from "../../../packages/course/test/meno.ts"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { CourseId, type LearnerId, SkillId } from "@tutor/domain"
import { makeStack, type Stack } from "../src/harness.ts"
import { agentOf, ev } from "./support/agent.ts"
import { sseEvents } from "./support/sse.ts"

const COURSE = CourseId.make("meno-inquiry")
const PARADOX = SkillId.make("paradox")
const BOBS_KEY = "sk-ant-api03-bobs-own-key-0123456789abcdefBOBK"

/** A beat in the owner's words, quoting Jowett exactly where it cites him. */
const FAITHFUL =
  "Socrates: “And now I know not what virtue is” [[Meno 80d]]. Meno asks back, “how will you enquire, Socrates, " +
  "into that which you do not know?” [[Meno 80d]]"
/** The same beat, with a line Plato never wrote and a page the text doesn't have. */
const FABRICATED =
  "Socrates: “All learning is remembering what the soul forgot at birth” [[Meno 81d]], as he says again at [[Meno 99a]]."

/**
 * The model as the hosted turn meets it: first it looks up the course the turn is on, then it answers. The stage draws
 * nothing.
 */
const model = (call: { readonly body: string }, n: number) => {
  const courseId = /on course `(meno-inquiry-[0-9a-f]+)`/.exec(call.body)?.[1] ?? "unknown"
  return call.body.includes("You draw the stage")
    ? [{ type: "text" as const, text: "null" }]
    : n === 1
      ? [{ type: "tool_use" as const, id: "toolu_1", name: "get_course", input: { courseId } }]
      : [{ type: "text" as const, text: "Let's start with Meno's question." }]
}

/**
 * M3: a course goes from its owner's hands to someone else's. The owner makes it, adds Jowett's Meno and a beat whose
 * citations are checked against it, and shares a fixed version with their word on the rights. Another learner finds
 * it, copies it, reuses the saved beat with no model call, and takes a hosted turn on it; the owner sees counts only.
 */
describe("M3: a shared course and the hosted tutor", () => {
  let stack: Stack
  let agent: ReturnType<typeof agentOf>
  let ada = ""
  let bob = ""
  let owner = "" as LearnerId
  /** The course's id in the catalogue, which publishing gives it: not the id it has among the owner's own courses. */
  let shared = "" as CourseId
  beforeAll(async () => {
    stack = await makeStack({ model })
    agent = agentOf(stack)
    owner = (await stack.learnerFor("ada")).learnerId
    await stack.learnerFor("bob")
    ada = (await agent.connect("ada")).access_token
    bob = (await agent.connect("bob")).access_token
  })
  afterAll(() => stack.dispose())

  it("makes the course, adds the Meno, and shares one version with the owner's word on its rights", async () => {
    await agent.ok(ada, "create_course", {
      eventId: ev(1),
      courseId: COURSE,
      title: "Meno on inquiry",
      skills: [{ id: PARADOX, name: "Meno's paradox", prerequisites: [] }]
    })
    const { edition, licence, referenceScheme, text, title, translator } = MENO_SOURCE
    const added = await agent.ok(ada, "add_source", {
      courseId: COURSE,
      title,
      edition,
      translator,
      licence,
      referenceScheme,
      text
    })
    expect(added).toMatchObject({ reused: false, source: { title: "Meno", translator: "Benjamin Jowett" } })
    // The same text again is the same source.
    expect(
      (await agent.ok(ada, "add_source", { courseId: COURSE, title, licence, referenceScheme, text })).reused
    ).toBe(true)

    const publish = (body: Record<string, unknown>) =>
      stack.page("ada", `/api/catalogue/${COURSE}/publish`, { method: "POST", body: { courseId: COURSE, ...body } })
    const unconfirmed = await publish({ visibility: "public", rightsConfirmed: false })
    expect(unconfirmed.status).toBe(422)
    expect(unconfirmed.json).toMatchObject({ _tag: "RightsNotConfirmed" })
    const published = await publish({
      visibility: "public",
      rightsConfirmed: true,
      description: "Can you look for it?"
    })
    expect(published.status, JSON.stringify(published.json)).toBe(200)
    expect(published.json).toMatchObject({ version: 1, visibility: "public", mine: true })
    shared = (published.json as any).courseId
    expect(shared).toMatch(new RegExp(`^${COURSE}-[0-9a-f]+$`))
    // Sharing it again unchanged is the same version: a version never changes once it is out.
    expect((await publish({ visibility: "public", rightsConfirmed: true })).json).toMatchObject({ version: 1 })
  })

  it("checks a beat's citations against the text before it is saved with the course", async () => {
    const check = (text: string) =>
      stack.run(BeatCheck.use((beats) => beats.check({ courseId: shared, viewer: owner, text })))
    await expect(check(FABRICATED)).rejects.toThrow(/isn't in Meno 81d|There is no 99a/)
    const refs = await check(FAITHFUL)
    expect(refs).toEqual(["Meno 80d"])
    await stack.run(
      Effect.flatMap(CourseStore, (store) =>
        store.saveBeat({
          courseId: shared,
          owner,
          skillId: PARADOX,
          title: "What virtue is",
          refs,
          payload: { text: FAITHFUL },
          pinned: true
        })
      )
    )
  })

  it("lets another learner find it, copy it, and reuse its saved beat with no model call", async () => {
    const browsed = await stack.call("/api/catalogue?query=meno")
    expect(browsed.status).toBe(200)
    expect(((await browsed.json()) as any).courses).toEqual([
      expect.objectContaining({ courseId: shared, version: 1, skills: 1, sources: 1 })
    ])
    const listed = await agent.ok(bob, "browse_courses", { query: "inquiry" })
    expect(listed.courses.map((c: any) => c.courseId)).toEqual([shared])

    const copied = await agent.ok(bob, "copy_course", { eventId: ev(2), courseId: shared })
    expect(copied).toMatchObject({ courseId: shared, version: 1, skills: 1 })
    expect((await agent.ok(bob, "list_courses")).courses.map((c: any) => c.courseId)).toEqual([shared])

    const before = stack.outside.model.length
    const found = await agent.ok(bob, "find_beats", { courseId: shared, ref: "Meno 80d" })
    expect(found.beats).toMatchObject([{ title: "What virtue is", refs: ["Meno 80d"], pinned: true, version: 1 }])
    expect(found.beats[0].payload).toEqual({ text: FAITHFUL })
    const hits = await agent.ok(bob, "search_corpus", { courseId: shared, query: "a tiresome dispute" })
    expect(hits.passages[0]).toMatchObject({ ref: "80e", title: "Meno" })
    const passage = await agent.ok(bob, "get_passage", {
      courseId: shared,
      sourceId: hits.passages[0].sourceId,
      ref: "80e"
    })
    expect(JSON.stringify(passage.units)).toContain("what a tiresome dispute you are introducing")
    expect(stack.outside.model).toHaveLength(before)
  })

  it("gives the owner counts and nothing about who", async () => {
    const counts = await stack.page("ada", `/api/catalogue/${shared}/counts`)
    expect(counts.status).toBe(200)
    expect(counts.json).toEqual({ enrolled: 1, activeThisWeek: expect.any(Number), finished: 0 })
    const bobsId = (await stack.learnerFor("bob")).learnerId
    expect(JSON.stringify(counts.json)).not.toMatch(new RegExp(`${bobsId}|bob|user_bob`))
    expect((await stack.page("bob", `/api/catalogue/${shared}/counts`)).status).toBe(403)
  })

  it("streams a hosted turn on the copied course over SSE, with the learner's own key", async () => {
    expect((await stack.page("bob", "/api/keys/anthropic", { method: "PUT", body: { key: BOBS_KEY } })).status).toBe(
      200
    )
    const turn = await stack.page("bob", "/api/agent/turn", {
      method: "POST",
      body: { courseId: shared, message: "Where should I start?" }
    })
    expect(turn.status).toBe(200)
    expect(turn.headers.get("content-type")).toContain("text/event-stream")
    expect(turn.headers.get("cache-control")).toBe("no-store")
    const events = sseEvents(String(turn.json))
    expect(events.map((e) => e._tag)).toEqual(["ToolCall", "ToolResult", "TextDelta", "Done"])
    expect(events[1]).toMatchObject({ name: "get_course", ok: true })
    expect(events[2]).toMatchObject({ text: "Let's start with Meno's question." })
    expect(stack.outside.model.every((call) => call.key === BOBS_KEY)).toBe(true)
    // The tool's answer went back to the model: the course as Bob has it, nobody else's.
    const second = stack.outside.model.find((call, i) => i > 0 && call.body.includes("tool_result"))
    expect(second?.body).toContain("Meno on inquiry")
    expect(second?.body).not.toContain(owner)
  })
})
