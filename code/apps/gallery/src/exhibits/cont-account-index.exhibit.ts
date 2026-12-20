/** Every account exhibit, in the order the list shows them, for the registry to take in one line. */
import type { Exhibit } from "../core/exhibit.ts"
import {
  contAccountAppearanceExhibit,
  contAccountNudgesExhibit,
  contAccountProfileExhibit
} from "./cont-account-profile.exhibit.ts"
import {
  contAccountConnectedAgentsExhibit,
  contAccountTokensExhibit,
  contAccountTutorKeyExhibit
} from "./cont-account-access.exhibit.ts"
import { contAccountConsentExhibit, contAccountDeviceCodeExhibit } from "./cont-account-connect.exhibit.ts"
import { contAccountDataExportExhibit, contAccountDeleteAccountExhibit } from "./cont-account-data.exhibit.ts"
import { contAccountMagicLinkEmailExhibit, contAccountNudgeEmailExhibit } from "./cont-account-emails.exhibit.ts"
import { contAccountAgeGateExhibit, contAccountStepUpExhibit } from "./cont-account-gate.exhibit.ts"
import {
  contAccountCheckEmailExhibit,
  contAccountMagicLinkExhibit,
  contAccountSignInExhibit
} from "./cont-account-sign-in.exhibit.ts"

export const CONT_ACCOUNT_EXHIBITS: ReadonlyArray<Exhibit> = [
  contAccountSignInExhibit,
  contAccountCheckEmailExhibit,
  contAccountMagicLinkExhibit,
  contAccountAgeGateExhibit,
  contAccountConsentExhibit,
  contAccountDeviceCodeExhibit,
  contAccountStepUpExhibit,
  contAccountProfileExhibit,
  contAccountConnectedAgentsExhibit,
  contAccountTokensExhibit,
  contAccountDataExportExhibit,
  contAccountDeleteAccountExhibit,
  contAccountNudgesExhibit,
  contAccountAppearanceExhibit,
  contAccountTutorKeyExhibit,
  contAccountMagicLinkEmailExhibit,
  contAccountNudgeEmailExhibit
]
