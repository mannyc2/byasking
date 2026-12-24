import { SkillId } from "@tutor/domain"
import { splitMarkdown } from "@tutor/core/corpus/markdown"
import type { AuthoredBeat } from "../../studio/beatPayload.ts"
import { PROGRAMS_AND_PROCESSES } from "../texts/programsText.ts"
import { closure, fixedPoint, iterative, recursive, substitution } from "./programsDiagrams.ts"
import { codeWalk, fencedCode } from "./scheme.ts"
import { diagramScene } from "./types.ts"

const units = new Map(splitMarkdown(PROGRAMS_AND_PROCESSES).map(({ ref, text }) => [ref, text]))
/** The Scheme in a section's fenced block, as the text has it, so a CodeWalk shows the code its citation names. */
const code = (ref: string): string => fencedCode(units.get(ref) ?? "")

const s = (id: string) => SkillId.make(id)
const words = (text: string) => ({ _tag: "Words" as const, says: { text } })
const at = (place: string) => `Programs and Processes ${place}`
const note = (line: number, id: string, text: string) => ({ line, part: { id, text, madeBy: "source" as const } })

/** Beats for Programs and Processes, each code walk showing the Scheme its citation names. */
export const programsBeats: ReadonlyArray<AuthoredBeat> = [
  {
    skillId: s("substitution"),
    title: "Evaluating by substitution",
    says: [
      {
        text: "In the substitution model you “replace the combination by the body of the procedure, with each parameter replaced by the value of the corresponding argument.”",
        cite: at("sec-1.2")
      },
      {
        text: "Read the trace from the top: “Each line is an expression equal in value to the one above it”.",
        cite: at("sec-1.4")
      },
      { text: "That is why the model comes first: “every step can be checked by hand”.", cite: at("sec-1.4") }
    ],
    ask: words("Write the trace for (sum-of-squares 2 5), one line per step."),
    scene: diagramScene(substitution),
    pinned: true
  },
  {
    skillId: s("applicative-order"),
    title: "Applicative order and normal order",
    says: [
      {
        text: "We evaluated 3 and 4 before substituting them, “which is called applicative order.”",
        cite: at("sec-1.5")
      },
      {
        text: "Substituting the unevaluated expressions instead, and evaluating them “only when their values are needed”, is normal order.",
        cite: at("sec-1.5")
      },
      {
        text: "Here the two agree, “but normal order may evaluate the same argument expression more than once.”",
        cite: at("sec-1.5")
      }
    ],
    ask: words("In (square (+ 1 2)), how many times does each order evaluate (+ 1 2)?"),
    scene: codeWalk("Two ways to evaluate (sum-of-squares 3 4)", code("sec-1.3"), {
      marks: { 3: { link: "link1" }, 4: { link: "link1" } },
      note: note(4, "applicative", "3 and 4 were already values when they were substituted")
    })
  },
  {
    skillId: s("recursion-iteration"),
    title: "A process that grows and shrinks",
    says: [
      {
        text: "The direct definition says “the factorial of n is n times the factorial of n minus 1, and that the factorial of 0 is 1.”",
        cite: at("sec-2.2")
      },
      {
        text: "Its trace grows, because the process “builds up a chain of deferred multiplications that it cannot perform yet”.",
        cite: at("sec-2.5")
      },
      { text: "The space needed grows with n: “This shape is a linear recursive process.”", cite: at("sec-2.5") }
    ],
    ask: words("How many multiplications are waiting on the widest line of the trace of (factorial 5)?"),
    scene: diagramScene(recursive),
    pinned: true
  },
  {
    skillId: s("recursion-iteration"),
    title: "A process that keeps its state in three numbers",
    says: [
      {
        text: "The second definition “keeps a running product and a counter, and updates both on every step.”",
        cite: at("sec-2.6")
      },
      {
        text: "Its trace “does not grow”: the whole state of the computation “is held in three numbers”.",
        cite: at("sec-2.9")
      },
      {
        text: "That is “a linear iterative process: its state is captured by a fixed number of state variables”.",
        cite: at("sec-2.9")
      }
    ],
    ask: words("If you stopped (factorial 3) at (fact-iter 2 3 3), what would you need to start it again?"),
    scene: diagramScene(iterative)
  },
  {
    skillId: s("tail-calls"),
    title: "A recursive procedure with an iterative process",
    says: [
      { text: "fact-iter calls itself, “yet the process it generates is iterative.”", cite: at("sec-2.10") },
      {
        text: "“Recursion describes the syntax of the definition”; the shape describes how the process evolves.",
        cite: at("sec-2.10")
      },
      {
        text: "An implementation that runs such a process in constant space “is called tail-recursive.”",
        cite: at("sec-2.10")
      }
    ],
    ask: words("When the call on the last line returns, what is left for fact-iter to do?"),
    scene: codeWalk("fact-iter", code("sec-2.7"), {
      marks: { 6: { link: "link1" } },
      note: note(6, "tail-call", "Nothing waits on this call: its value is the value of the whole")
    })
  },
  {
    skillId: s("higher-order"),
    title: "Naming a pattern with a procedure",
    says: [
      {
        text: "“A procedure that takes a procedure as an argument, or returns one as its value, is called a higher-order procedure.”",
        cite: at("sec-3.1")
      },
      {
        text: "The three sums “differ only in the term they add and in how they step from one value of the index to the next.”",
        cite: at("sec-3.2")
      },
      {
        text: "So sum takes term and next as parameters, and “A lambda expression creates a procedure without giving it a name.”",
        cite: at("sec-3.6")
      }
    ],
    ask: words("Write sum-odds with sum. What do you pass as term, and what as next?"),
    scene: codeWalk("sum, and sum-cubes written with it", code("sec-3.5"), {
      marks: { 1: { link: "link1" }, 6: { link: "link1" } },
      note: note(6, "parts", "The two lambdas are the parts that varied: the term and the step")
    }),
    pinned: true
  },
  {
    skillId: s("closures"),
    title: "What a closure remembers",
    says: [
      { text: "A procedure made by lambda “remembers the environment in which it was created”.", cite: at("sec-4.1") },
      {
        text: "“The pair of a procedure's code and the environment it was made in is called a closure.”",
        cite: at("sec-4.1")
      },
      {
        text: "So add-five finds n “in the environment where the lambda was evaluated, in which n is 5.”",
        cite: at("sec-4.3")
      },
      {
        text: "Because that place is fixed by where the procedure was written, “this rule is called lexical scope.”",
        cite: at("sec-4.3")
      }
    ],
    ask: words(
      "If add-five were called from inside a procedure with an n of its own, set to 100, what would (add-five 10) give?"
    ),
    scene: diagramScene(closure),
    pinned: true
  },
  {
    skillId: s("state"),
    title: "When a name stops standing for one value",
    says: [
      { text: "A closure “can also hold state that only it can reach.”", cite: at("sec-4.5") },
      {
        text: "Once set! can change it, “the substitution model fails, because a name no longer stands for one value throughout a computation.”",
        cite: at("sec-4.7")
      },
      {
        text: "Variables become places in environments, “which is the environment model of evaluation.”",
        cite: at("sec-4.7")
      }
    ],
    ask: words("Make two counters. Call the first twice and the second once: what does each return next?"),
    scene: codeWalk("make-counter", code("sec-4.6"), {
      marks: { 2: { link: "link1" }, 4: { state: "attention" } },
      note: note(4, "assignment", "After this line, count names a different number than before")
    })
  },
  {
    skillId: s("self-application"),
    title: "Recursion by passing a procedure to itself",
    says: [
      { text: "The lambda calculus “has no define at all”, so nothing has a name to call.", cite: at("sec-5.1") },
      { text: "“The trick is to pass the procedure to itself.”", cite: at("sec-5.2") },
      { text: "Each call hands itself on as self, and (self self (- n 1)) is the recursion.", cite: at("sec-5.3") }
    ],
    ask: words("What would go wrong if the inner call were (self (- n 1))?"),
    scene: codeWalk("Factorial of 5 with no name", code("sec-5.3"), {
      marks: { 1: { link: "link1" }, 2: { link: "link1" } },
      note: note(2, "argument", "The same procedure again, given as the self of the first")
    })
  },
  {
    skillId: s("y-combinator"),
    title: "Y ties the knot",
    says: [
      {
        text: "Y “takes a procedure that describes one step of the recursion, given the procedure to use for the rest, and returns the procedure that recurs.”",
        cite: at("sec-5.4")
      },
      { text: "“Y ties the knot: the value of (Y f) is a fixed point of f”.", cite: at("sec-5.6") },
      { text: "The inner lambda “delays the self-application until an argument arrives”.", cite: at("sec-5.6") },
      {
        text: "Naming is a convenience: “self-reference can be built out of nothing but procedures and application.”",
        cite: at("sec-5.7")
      }
    ],
    ask: words("Without the inner (lambda (v) ((x x) v)), what would applicative order do with (Y f)?"),
    scene: diagramScene(fixedPoint),
    pinned: true
  }
]
