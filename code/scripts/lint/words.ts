/** What a person reads on a screen: no separators between values (decision 14), and no line over a heading. */
import ts from "typescript"
import { posixPath, type Rule } from "./rule.ts"

/** A separator between two values in visible text: a middle dot, bullet, pipe, slash or dash with spaces round it. */
const SEPARATOR = /\S\s+(·|•|\||\/|—|–|-)\s+\S/

/** Files whose text a person reads on a screen. */
const VISIBLE_TEXT = /(apps\/(web|gallery|tui|ios)|packages\/ui)\/src\/|apps\/api\/src\/pages\.ts$/

/** A separator alone, as in `.join(" · ")` or between two values of a template. */
const ONLY_SEPARATOR = /^\s*(·|•|\||\/|—|–|-)\s*$/
const JOINING = /^\s+(·|•|\||\/|—|–|-)\s+$/

const isVisibleTextFile = (file: string) => VISIBLE_TEXT.test(posixPath(file)) && !file.endsWith("forward.ts")

/** What an eyebrow gets called, as an option, a function, or a part of a class name. */
const EYEBROW_NAME = /^(eyebrow|kicker|overline)$|(^|[-_ ])(eyebrow|kicker|overline)([-_ ]|$)|(E|^e)yebrow/

/** The type roles smaller than a paragraph. */
const SMALL_ROLES = new Set(["small", "label", "code"])

/** What may be drawn for a child: `when && x` and `when ? x : y` draw their branches. */
const drawn = (node: ts.Expression): ReadonlyArray<ts.Expression> => {
  if (ts.isParenthesizedExpression(node)) return drawn(node.expression)
  if (ts.isConditionalExpression(node)) return [...drawn(node.whenTrue), ...drawn(node.whenFalse)]
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
    return drawn(node.right)
  }
  return [node]
}

/** The call an element starts from: `Text(h, o)` in `Text(h, o).class("x").children(y)`. */
const elementCall = (node: ts.Expression): ts.CallExpression | undefined => {
  if (!ts.isCallExpression(node)) return undefined
  return ts.isPropertyAccessExpression(node.expression) ? elementCall(node.expression.expression) : node
}

const isCallOf = (call: ts.CallExpression | undefined, names: ReadonlyArray<string>) =>
  call !== undefined && ts.isIdentifier(call.expression) && names.includes(call.expression.text)

/** The option's text, when the call spells it out: `"small"` for `role` in `Text(h, { role: "small" })`. */
const optionText = (call: ts.CallExpression, name: string): string | undefined => {
  for (const argument of call.arguments) {
    if (!ts.isObjectLiteralExpression(argument)) continue
    for (const property of argument.properties) {
      if (ts.isPropertyAssignment(property) && property.name.getText() === name) {
        return ts.isStringLiteral(property.initializer) ? property.initializer.text : undefined
      }
    }
  }
  return undefined
}

/** Words set smaller or fainter than a paragraph: `Text`, `Span`, or a heading in a small role. */
const isFaint = (node: ts.Expression): boolean => {
  const call = elementCall(node)
  if (call === undefined || !isCallOf(call, ["Text", "Span", "Heading"])) return false
  if (SMALL_ROLES.has(optionText(call, "role") ?? "")) return true
  return !isCallOf(call, ["Heading"]) && ["quiet", "muted"].includes(optionText(call, "tone") ?? "")
}

const isHeading = (node: ts.Expression): boolean => isCallOf(elementCall(node), ["Heading"]) && !isFaint(node)

/** An element's `.key(...)`: it tells siblings apart and is never shown. */
const isElementKey = (node: ts.Node) =>
  ts.isCallExpression(node.parent) &&
  ts.isPropertyAccessExpression(node.parent.expression) &&
  node.parent.expression.name.text === "key"

/** A path such as `/captures/${a}/${b}.png`. */
const isPath = (node: ts.TemplateExpression) => /^\/\S+$/.test(node.head.text)

export const separator: Rule = ({ file, isTest }, report) => {
  if (isTest || !isVisibleTextFile(file)) return undefined
  return (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const isModulePath = ts.isImportDeclaration(node.parent) || ts.isExportDeclaration(node.parent)
      if (isModulePath || !(SEPARATOR.test(node.text) || JOINING.test(node.text))) return
      const message = `Visible text joins values with a separator: "${node.text}". Put each value on its own line.`
      report("separator", node, message)
    } else if (ts.isTemplateExpression(node) && !isElementKey(node) && !isPath(node)) {
      // `${a} · ${b}`: a span that is only a separator between two values.
      for (const { literal } of node.templateSpans.slice(0, -1)) {
        if (!ONLY_SEPARATOR.test(literal.text)) continue
        report("separator", node, "Visible text joins two values with a separator. Put each value on its own line.")
      }
    }
  }
}

/** Things written side by side, which are drawn one after the other. */
const siblingsIn = (node: ts.Node): ReadonlyArray<ts.Expression> => {
  if (ts.isCallExpression(node)) return node.arguments
  return ts.isArrayLiteralExpression(node) ? node.elements : []
}

export const eyebrow: Rule = ({ file, isTest }, report) => {
  if (isTest || !isVisibleTextFile(file)) return undefined
  return (node) => {
    const siblings = siblingsIn(node)
    siblings.forEach((sibling, i) => {
      const next = siblings[i + 1]
      if (next === undefined || !drawn(sibling).some(isFaint) || !drawn(next).some(isHeading)) return
      report("no-eyebrow", sibling, "A small line over a heading is an eyebrow. Put it under the heading, or drop it.")
    })
    const named = ts.isIdentifier(node) || ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)
    if (named && EYEBROW_NAME.test(node.text)) report("no-eyebrow", node, `"${node.text}": the design has no eyebrows.`)
  }
}
