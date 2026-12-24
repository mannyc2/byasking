/** A cast the compiler can't check says why it holds. */
import ts from "typescript"
import type { Rule } from "./rule.ts"

/** `x as unknown as T`, `x as object as T` and `x as never` each switch the type checker off for a value. */
const isForced = (node: ts.AsExpression) =>
  node.type.kind === ts.SyntaxKind.NeverKeyword ||
  (ts.isAsExpression(node.expression) &&
    [ts.SyntaxKind.UnknownKeyword, ts.SyntaxKind.ObjectKeyword].includes(node.expression.type.kind))

/** The nodes a reason can stand over: the cast's own line, or the start of any statement or member it's in. */
const isExplained = (node: ts.Node, source: ts.SourceFile): boolean => {
  for (let at: ts.Node = node; !ts.isSourceFile(at); at = at.parent) {
    const comments = ts.getLeadingCommentRanges(source.text, at.getFullStart()) ?? []
    if (comments.some(({ end, pos }) => source.text.slice(pos, end).includes("SAFETY:"))) return true
    // A reason inside a function is about that function, so the search stops at the statement that holds it.
    if (ts.isStatement(at) && (ts.isBlock(at.parent) || ts.isSourceFile(at.parent))) return false
  }
  return false
}

export const forcedCasts: Rule = ({ isTest }, report, source) => {
  if (isTest) return undefined
  return (node) => {
    if (!ts.isAsExpression(node) || !isForced(node) || isExplained(node, source)) return
    report(
      "cast-says-why",
      node,
      "This cast switches the type checker off. Say why it holds in a `// SAFETY:` comment."
    )
  }
}
