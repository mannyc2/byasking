/**
 * The bundle starts here, on the phone. Tests start at `main.ts` instead,
 * with fakes for everything this module reaches for.
 */
import "@effect/ui-native/networking"
import { NativeApp, NativeHttpClient } from "@effect/ui-native"
import { Socket } from "effect/socket"
import { layerApp } from "./main.ts"
import { findAudio, layerAudio } from "./services/audio.ts"
import { Haptics } from "./services/haptics.ts"
import { findKeychain, Preferences, SecureStore } from "./services/storage.ts"

const keychain = findKeychain(globalThis)

NativeApp.register(
  layerApp({
    http: NativeHttpClient.layer,
    // Without expo-secure-store linked (a bare simulator build), sign-in lasts until the app quits.
    vault: keychain === undefined ? SecureStore.layerMemory() : SecureStore.layerKeychain(keychain),
    preferences: keychain === undefined ? Preferences.layerMemory() : Preferences.layerKeychain(keychain),
    haptics: Haptics.layerVibration,
    sockets: Socket.layerWebSocketConstructorGlobal,
    // Without a player module linked, the voice's words keep their times in silence.
    audio: layerAudio(findAudio(globalThis))
  })
)
