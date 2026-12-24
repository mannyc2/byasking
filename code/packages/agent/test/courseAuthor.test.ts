import { describe, expect, it } from "@effect/vitest"
import { Effect, Fiber, Layer, Option, Ref, Result } from "effect"
import { AiError } from "effect/ai"
import { TestClock } from "effect/testing"
import type { TextDescription } from "@tutor/core/capabilities/authoring"
import { CourseId, CourseVersion, SkillId } from "@tutor/domain"
import type { SkillMapEdit } from "@tutor/domain/deciders/skillMapEdit"
import { AUTHOR_TIMEOUT } from "../src/authorModel.ts"
import { CourseAuthor, NO_PROPOSAL } from "../src/courseAuthor.ts"
import { BudgetExhausted, ByoKeyRejected, NotEntitled } from "../src/errors.ts"
import { type AuthoredMap, checkChanges } from "../src/mapProposal.ts"
import { ByoKeys, ModelAccess, type ModelGrant } from "../src/modelAccess.ts"
import { onlyShown } from "../src/textDescription.ts"
import { aiError, json, type Script, scripted } from "./support/scripted.ts"
import { caller } from "./support/world.ts"
import { test } from "../../domain/test/effectTest.ts"

const id = (name: string) => SkillId.make(name)
const map: AuthoredMap = {
  courseId: CourseId.make("logic"),
  title: "Logic",
  version: CourseVersion.make(3),
  skills: [
    { id: id("tables"), name: "Read a truth table", prerequisites: [] },
    { id: id("proofs"), name: "Write a proof", prerequisites: [id("tables")] }
  ]
}
const add = (skillId: string, over: object = {}) => ({
  _tag: "AddSkill",
  skillId,
  name: "Find a counterexample",
  prerequisites: ["tables"],
  after: "tables",
  ...over
})
const proposal = (...changes: ReadonlyArray<object>) => json({ say: "A counterexample comes before a proof.", changes })

/** The author's model on a script, paid for by our key: what it was sent, what it was charged for and what it spent. */
const world = (script: Script, over: Partial<ModelGrant> = {}) =>
  Effect.gen(function* () {
    const model = yield* scripted(script)
    const spent = yield* Ref.make(0)
    const grant: ModelGrant = {
      payer: "platform",
      model: model.layer,
      charge: () => Effect.void,
      record: (_, { input, output }) =>
        Effect.as(
          Ref.update(spent, (sum) => sum + input + output),
          Option.none()
        ),
      refine: (error) => error,
      ...over
    }
    const access = Layer.succeed(ModelAccess, { grant: () => Effect.succeed(grant) })
    const layer = CourseAuthor.layer.pipe(Layer.provide(Layer.mergeAll(access, ByoKeys.none)))
    return { layer, sent: model.sent, spent }
  })

const ask = (message = "Add something on counterexamples") =>
  CourseAuthor.use((author) => author.propose({ learnerId: caller.learnerId, map, message, earlier: [] }))
const opening = "MENO\nBy Plato\nTranslated by Benjamin Jowett\n\nPERSONS OF THE DIALOGUE"
const read = CourseAuthor.use((author) => author.describe({ learnerId: caller.learnerId, opening }))

/** The words of a request's messages, all of them in one string. */
const wordsOf = (sent: unknown) => JSON.stringify(sent)

describe("checkChanges", () => {
  const check = (...edits: ReadonlyArray<object>) => checkChanges(map, edits as ReadonlyArray<SkillMapEdit>)
  const problems = (...edits: ReadonlyArray<object>) =>
    Result.match(check(...edits), { onFailure: (all) => all, onSuccess: () => [] })

  it("runs each change on the map the one before it left", () => {
    const changes = Result.getOrThrow(
      check(add("cases"), { _tag: "UpdatePrerequisites", skillId: "proofs", prerequisites: ["tables", "cases"] })
    )
    expect(changes.map(({ _tag }) => _tag)).toEqual(["AddSkill", "UpdatePrerequisites"])
  })

  it("leaves out a change that changes nothing, which would not move the version on", () => {
    expect(Result.getOrThrow(check({ _tag: "RenameSkill", skillId: "proofs", name: "Write a proof" }))).toEqual([])
  })

  it("names the change that can't be made and why", () => {
    expect(problems(add("proofs"))).toEqual(["change 1, AddSkill: skill proofs appears twice"])
    expect(problems(add("Meno's Paradox"))[0]).toMatch(/^change 1, AddSkill: skillId: /)
    expect(problems(add("cases"), add("more", { prerequisites: ["ghost"] }))).toEqual([
      "change 2, AddSkill: skill more needs ghost, which isn't in the map"
    ])
    expect(problems({ _tag: "UpdatePrerequisites", skillId: "tables", prerequisites: ["proofs"] })).toEqual([
      "change 1, UpdatePrerequisites: the prerequisites form a cycle"
    ])
  })
})

describe("CourseAuthor.propose", () => {
  test("answers with changes that can be applied, and counts what they cost", function* () {
    const { layer, sent, spent } = yield* world({ generate: [proposal(add("cases"))] })
    const answer = yield* ask().pipe(Effect.provide(layer))
    expect(answer).toEqual({ say: "A counterexample comes before a proof.", changes: [add("cases")] })
    expect(yield* Ref.get(spent)).toBe(15)
    const [request] = yield* Ref.get(sent)
    expect(wordsOf(request?.prompt)).toContain("Read a truth table")
  })

  test("tells the model what was wrong once, and takes the corrected list", function* () {
    const { layer, sent, spent } = yield* world({ generate: [proposal(add("proofs")), proposal(add("cases"))] })
    const { changes } = yield* ask().pipe(Effect.provide(layer))
    expect(changes).toEqual([add("cases")])
    const requests = yield* Ref.get(sent)
    expect(requests).toHaveLength(2)
    expect(wordsOf(requests[1]?.prompt)).toContain("skill proofs appears twice")
    expect(yield* Ref.get(spent)).toBe(30)
  })

  test("proposes nothing after two tries that can't be applied, and says so", function* () {
    const { layer } = yield* world({ generate: [proposal(add("proofs")), json({ nonsense: true })] })
    expect(yield* ask().pipe(Effect.provide(layer))).toEqual({ say: NO_PROPOSAL, changes: [] })
  })

  test("answers a question in words alone", function* () {
    const { layer } = yield* world({ generate: [json({ say: "It covers proofs last.", changes: [] })] })
    expect(yield* ask("What comes last?").pipe(Effect.provide(layer))).toEqual({
      say: "It covers proofs last.",
      changes: []
    })
  })

  test("asks nothing of the model when nobody pays for it", function* () {
    const access = Layer.succeed(ModelAccess, { grant: (_, __, use) => Effect.fail(new NotEntitled({ use })) })
    const layer = CourseAuthor.layer.pipe(Layer.provide(Layer.mergeAll(access, ByoKeys.none)))
    expect(yield* ask().pipe(Effect.provide(layer), Effect.flip)).toMatchObject({ _tag: "NotEntitled" })
    expect(yield* read.pipe(Effect.provide(layer), Effect.flip)).toMatchObject({ _tag: "NotEntitled" })
  })

  test("stops before a second try the budget doesn't cover", function* () {
    const { layer, sent } = yield* world(
      { generate: [proposal(add("proofs"))] },
      { charge: (use) => Effect.fail(new BudgetExhausted({ use })) }
    )
    expect(yield* ask().pipe(Effect.provide(layer), Effect.flip)).toMatchObject({ _tag: "BudgetExhausted" })
    expect(yield* Ref.get(sent)).toHaveLength(1)
  })

  test("says when the learner's own key was refused, and when the model gave no answer", function* () {
    const failing = { generate: [aiError(new AiError.InternalProviderError({ description: "overloaded" }))] }
    const down = yield* world(failing)
    expect(yield* ask().pipe(Effect.provide(down.layer), Effect.flip)).toMatchObject({ _tag: "ModelUnavailable" })

    const refused = yield* world(failing, {
      payer: "byo",
      refine: <E>(error: E) => (AiError.isAiError(error) ? new ByoKeyRejected({ problem: "invalid" }) : error)
    })
    expect(yield* ask().pipe(Effect.provide(refused.layer), Effect.flip)).toMatchObject({
      _tag: "ByoKeyRejected",
      problem: "invalid"
    })

    const silent = yield* world({ generate: ["hang"] })
    const waiting = yield* ask().pipe(Effect.provide(silent.layer), Effect.flip, Effect.forkChild)
    yield* TestClock.adjust(AUTHOR_TIMEOUT)
    expect(yield* Fiber.join(waiting)).toMatchObject({ _tag: "ModelUnavailable" })
  })
})

describe("CourseAuthor.draft", () => {
  const course = (over: object = {}) => ({
    title: "Clear thinking",
    skills: [
      { id: "claims", name: "Tell a claim from its reasons", prerequisites: [] },
      { id: "fallacies", name: "Spot a bad reason", prerequisites: ["claims"] }
    ],
    ...over
  })
  const draft = CourseAuthor.use((author) => author.draft({ learnerId: caller.learnerId, goal: "Think clearly" }))

  test("plans a course from the goal alone, paid for and counted as a draft", function* () {
    const charged = yield* Ref.make<ReadonlyArray<string>>([])
    const { layer, sent, spent } = yield* world(
      { generate: [json({ title: "Clear thinking", skills: [] }), json(course())] },
      { charge: (use) => Ref.update(charged, (all) => [...all, use]) }
    )
    expect(yield* draft.pipe(Effect.provide(layer))).toEqual(course())
    expect(wordsOf((yield* Ref.get(sent))[0]?.prompt)).toContain("Think clearly")
    expect(yield* Ref.get(charged)).toEqual(["draft"])
    expect(yield* Ref.get(spent)).toBe(30)
  })

  test("gives no course when two tries can't be used, and tells the model why the first couldn't", function* () {
    const loop = course({
      skills: [
        { id: "a", name: "One", prerequisites: ["b"] },
        { id: "b", name: "Two", prerequisites: ["a"] }
      ]
    })
    const { layer, sent } = yield* world({ generate: [json(loop), json(course({ title: "" }))] })
    expect(yield* draft.pipe(Effect.provide(layer), Effect.flip)).toMatchObject({ _tag: "ModelUnavailable" })
    expect(wordsOf((yield* Ref.get(sent))[1]?.prompt)).toContain("the prerequisites form a cycle")
  })
})

describe("CourseAuthor.describe", () => {
  const said = (over: Partial<TextDescription> = {}): TextDescription => ({
    title: "Meno",
    author: "Plato",
    translator: "Benjamin Jowett",
    edition: "",
    licence: "",
    ...over
  })

  test("reports what the text shows, counted like any other call", function* () {
    const { layer, spent } = yield* world({ generate: [json(said())] })
    expect(yield* read.pipe(Effect.provide(layer))).toEqual(said())
    expect(yield* Ref.get(spent)).toBe(15)
  })

  test("leaves empty what the text doesn't say, even when the model fills it in", function* () {
    const { layer } = yield* world({ generate: [json(said({ edition: "Oxford, 1892", licence: "Public domain" }))] })
    expect(yield* read.pipe(Effect.provide(layer))).toEqual(said())
  })

  test("has no description when the answer isn't one", function* () {
    const { layer } = yield* world({ generate: [json({ title: 4 })] })
    expect(yield* read.pipe(Effect.provide(layer), Effect.flip)).toMatchObject({ _tag: "ModelUnavailable" })
  })

  it("takes a licence only as the text words it, and a title from the file's name", () => {
    const from = {
      opening: "The public has no claim here. Eminent domain is chapter two.",
      fileName: "plato_meno-1.txt"
    }
    expect(onlyShown(said({ translator: "", licence: "Public domain" }), from)).toEqual(said({ translator: "" }))
    const licensed = { opening: "This work is licensed\n under CC BY 4.0." }
    expect(onlyShown(said({ licence: "CC BY 4.0" }), licensed).licence).toBe("CC BY 4.0")
  })
})
