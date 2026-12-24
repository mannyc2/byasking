/** The buttons of the narration bar, written once. Each host lays them out in its own order. */
import type { Kit } from "../kit/kit.ts"
import { hasVoice } from "./deck.logic.ts"
import {
  type NarrationBarModel,
  type NarrationBarProps,
  NarrationMessage as Message,
  paceChoices,
  paceOf,
  playLabel
} from "./narration.logic.ts"

export const narrationParts = (Ui: Kit<Message>, { track }: NarrationBarProps, { clock }: NarrationBarModel) => {
  const { muted, pace, status } = clock
  const step = (label: string, icon: "back" | "forward", onPress: Message) =>
    Ui.Pressable({ label, icon, iconOnly: true, emphasis: "bare", onPress })
  return {
    transport: [
      step("Back a step", "back", Message.SteppedBack()),
      Ui.Pressable({
        label: playLabel(clock),
        icon: status === "playing" ? "pause" : status === "ended" ? "replay" : "play",
        iconOnly: true,
        onPress: Message.ToggledPlay()
      }),
      step("On a step", "forward", Message.SteppedForward())
    ],
    pace: Ui.ChoiceGroup({
      key: "pace",
      label: "Pace",
      hideLabel: true,
      layout: "segmented",
      value: String(pace),
      choices: paceChoices,
      onPick: (value) => Message.PickedPace({ pace: paceOf(value) })
    }),
    voice:
      hasVoice(track) &&
      Ui.Pressable({ label: "Voice", size: "small", pressed: !muted, onPress: Message.ToggledMute() })
  }
}
