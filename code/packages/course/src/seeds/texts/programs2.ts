/** Programs and Processes, sections 4 and 5: an original text for this course, dedicated to the public domain (CC0 1.0). */
export const PROGRAMS_2 = `
# Closures and lexical scope

A procedure returned as a value carries something with it. When a lambda expression is evaluated, the procedure it creates remembers the environment in which it was created, and its free variables are looked up there whenever it is later applied. The pair of a procedure's code and the environment it was made in is called a closure.

\`\`\`scheme
(define (make-adder n)
  (lambda (x) (+ x n)))
(define add-five (make-adder 5))
(add-five 10)
15
\`\`\`

The variable n is not a parameter of the inner procedure; it is free in it. When add-five is applied to 10, the body (+ x n) finds x among the procedure's own parameters and n in the environment where the lambda was evaluated, in which n is 5. Because the place where a variable is found is fixed by where the procedure was written in the text, this rule is called lexical scope.

Lexical scope is what makes higher-order procedures reliable. A closure does the same thing wherever it is called from, because its free variables mean what they meant where it was written. Under the other rule, dynamic scope, a free variable would be looked up wherever the procedure happened to be called, and the meaning of a procedure would depend on who called it.

A closure can also hold state that only it can reach. Two calls to the same maker produce two closures with two separate environments, and neither can see into the other.

\`\`\`scheme
(define (make-counter)
  (let ((count 0))
    (lambda ()
      (set! count (+ count 1))
      count)))
\`\`\`

Once a procedure can change a variable with set!, the substitution model fails, because a name no longer stands for one value throughout a computation. We must then think of variables as places in environments, which is the environment model of evaluation.

# Recursion without names

Every recursive procedure so far has called itself by name. That leaves a puzzle: can a procedure be recursive if it has no name to call? The question matters because the lambda calculus, the small formal language that lambda expressions come from, has no define at all. It has only variables, procedures of one argument, and application.

The trick is to pass the procedure to itself. A procedure that expects to receive itself as an argument can call that argument to recur.

\`\`\`scheme
((lambda (self n) (if (= n 0) 1 (* n (self self (- n 1)))))
 (lambda (self n) (if (= n 0) 1 (* n (self self (- n 1)))))
 5)
\`\`\`

This works, but the self-application is tangled into the body of factorial. The Y combinator separates the two. It takes a procedure that describes one step of the recursion, given the procedure to use for the rest, and returns the procedure that recurs.

\`\`\`scheme
(define (Y f)
  ((lambda (x) (f (lambda (v) ((x x) v))))
   (lambda (x) (f (lambda (v) ((x x) v))))))
(define fact
  (Y (lambda (self)
       (lambda (n) (if (= n 0) 1 (* n (self (- n 1))))))))
(fact 5)
120
\`\`\`

The procedure given to Y never refers to itself. It receives self as an ordinary parameter and uses it for the smaller case. Y ties the knot: the value of (Y f) is a fixed point of f, a procedure p such that (f p) behaves exactly like p. The extra (lambda (v) ...) delays the self-application until an argument arrives; without it, applicative order would expand (x x) forever before doing any work.

The lesson is not that programs should be written this way. It is that recursion does not need a mechanism of its own: naming is a convenience, and self-reference can be built out of nothing but procedures and application.
`
