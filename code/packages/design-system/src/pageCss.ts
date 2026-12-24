/** The tokens, the buttons and the fields, for a page the server writes by itself and no app draws. */
import { tokensCss } from "./css.ts"
import { actionCss } from "./styles/action.ts"
import { fieldsCss } from "./styles/fields.ts"

export const pageCss = (): string => [tokensCss(), actionCss, fieldsCss].join("\n")
