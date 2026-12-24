/** What a failed call to the API means on the phone. The calls themselves go through `@tutor/core/client`. */
import type { ApiFailed } from "@tutor/core/client"

/** No answer came back: the phone is offline or the API is out of reach. */
export const isOffline = ({ status }: ApiFailed) => status === 0
