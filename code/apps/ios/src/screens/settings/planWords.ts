/** Where the phone sends the learner for billing: the web's own Settings tab. */
import { SITE_ORIGIN } from "../../routes.ts"

export const BILLING_ADDRESS = `${SITE_ORIGIN}/settings?tab=billing`
export const NOT_OPENED = "Safari couldn't open it. On any device, open tutor.byasking.com, then Settings."
