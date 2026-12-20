/** Programs and Processes, sections 1 to 3: an original text for this course, dedicated to the public domain (CC0 1.0). */
export const PROGRAMS_1 = `
# Expressions and the substitution model

A program is a description of a process. When we write an expression we are not yet computing anything; we are writing down a rule that a machine will later follow. To understand a program, then, we need a model of what following the rule looks like.

The simplest such model is the substitution model. To evaluate a combination, first evaluate the operator and each operand. If the operator is a compound procedure, replace the combination by the body of the procedure, with each parameter replaced by the value of the corresponding argument. Then evaluate the body. Nothing is remembered between steps except the expression itself.

\`\`\`scheme
(define (square x) (* x x))
(define (sum-of-squares a b) (+ (square a) (square b)))
(sum-of-squares 3 4)
(+ (square 3) (square 4))
(+ (* 3 3) (* 4 4))
(+ 9 16)
25
\`\`\`

Read from top to bottom, the trace is the whole story of the computation. Each line is an expression equal in value to the one above it, and the last line is a value that cannot be reduced further. This is why the substitution model is worth learning first: every step can be checked by hand, and a wrong belief about a program shows up as a line you cannot justify.

The model has an order built into it. We evaluated the arguments 3 and 4 before substituting them, which is called applicative order. We could instead substitute the unevaluated argument expressions and evaluate them only when their values are needed, which is called normal order. For the procedures in this section both orders give the same answer, but normal order may evaluate the same argument expression more than once.

The substitution model is a model, not a description of the machine. Real interpreters keep environments rather than rewriting text, and the model stops working as soon as a variable can change its value. Until then it is exactly right, and it is the clearest way to see what a procedure does.

# Recursive and iterative processes

A procedure is a piece of text; a process is what happens when the procedure runs. Two procedures that compute the same function can generate processes with very different shapes, and the shape decides how much time and space the computation needs.

Consider the factorial of n, the product of the integers from 1 to n. The most direct definition says that the factorial of n is n times the factorial of n minus 1, and that the factorial of 0 is 1.

\`\`\`scheme
(define (factorial n)
  (if (= n 0)
      1
      (* n (factorial (- n 1)))))
\`\`\`

\`\`\`scheme
(factorial 3)
(* 3 (factorial 2))
(* 3 (* 2 (factorial 1)))
(* 3 (* 2 (* 1 (factorial 0))))
(* 3 (* 2 (* 1 1)))
(* 3 (* 2 1))
(* 3 2)
6
\`\`\`

The trace grows and then shrinks. While it grows, the process builds up a chain of deferred multiplications that it cannot perform yet, because each one waits for a value still being computed. The interpreter must remember every one of them, so the space needed grows linearly with n. This shape is a linear recursive process.

A second definition keeps a running product and a counter, and updates both on every step.

\`\`\`scheme
(define (factorial n)
  (fact-iter 1 1 n))
(define (fact-iter product counter max-count)
  (if (> counter max-count)
      product
      (fact-iter (* counter product) (+ counter 1) max-count)))
\`\`\`

\`\`\`scheme
(factorial 3)
(fact-iter 1 1 3)
(fact-iter 1 2 3)
(fact-iter 2 3 3)
(fact-iter 6 4 3)
6
\`\`\`

This trace does not grow. At every step the whole state of the computation is held in three numbers, so the process could be stopped and restarted from any line. This shape is a linear iterative process: its state is captured by a fixed number of state variables, together with a rule for updating them and a test for when to stop.

Notice that fact-iter is a recursive procedure, since it calls itself, yet the process it generates is iterative. Recursion describes the syntax of the definition; iteration and recursion as shapes describe the evolution of the process. An implementation that runs an iterative process in constant space, even when it is written as a recursive call, is called tail-recursive.

# Procedures as values

Procedures that manipulate data are useful; procedures that manipulate procedures are more useful still. A procedure that takes a procedure as an argument, or returns one as its value, is called a higher-order procedure.

Here are three procedures that compute three different sums. They differ only in the term they add and in how they step from one value of the index to the next.

\`\`\`scheme
(define (sum-integers a b)
  (if (> a b) 0 (+ a (sum-integers (+ a 1) b))))
(define (sum-cubes a b)
  (if (> a b) 0 (+ (* a a a) (sum-cubes (+ a 1) b))))
(define (sum-odds a b)
  (if (> a b) 0 (+ a (sum-odds (+ a 2) b))))
\`\`\`

The repeated pattern is an idea that has not yet been named. We name it by making the varying parts into parameters.

\`\`\`scheme
(define (sum term a next b)
  (if (> a b)
      0
      (+ (term a) (sum term (next a) next b))))
(define (sum-cubes a b)
  (sum (lambda (x) (* x x x)) a (lambda (x) (+ x 1)) b))
\`\`\`

A lambda expression creates a procedure without giving it a name. The expression (lambda (x) (* x x x)) is a procedure that cubes its argument, in the same sense that 3 is a number: it can be passed, returned and stored like any other value. Writing sum once and passing it the varying parts is abstraction in its plainest form: we gave a name to a pattern, so we can talk about the pattern itself.
`
