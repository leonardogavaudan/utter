import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { ApiKeySource } from "./bindings/ApiKeySource";
import type { Dictation } from "./bindings/Dictation";
import type { Microphone } from "./bindings/Microphone";
import type { MicrophoneStatus } from "./bindings/MicrophoneStatus";
import type { Notice } from "./bindings/Notice";
import type { PermissionKind } from "./bindings/PermissionKind";
import type { Permissions } from "./bindings/Permissions";
import type { Phase } from "./bindings/Phase";
import type { ProviderId } from "./bindings/ProviderId";
import type { ProviderPreset } from "./bindings/ProviderPreset";
import type { Role } from "./bindings/Role";
import type { Settings } from "./bindings/Settings";

export const API_KEYS_CHANGED = "utter:api-keys-changed";

export const api = {
  getSettings: () => invoke<Settings>("get_settings"),
  saveSettings: (settings: Settings) => invoke<Settings>("save_settings", { settings }),
  listProviders: () => invoke<ProviderPreset[]>("list_providers"),
  listModels: (provider: ProviderId, role: Role, baseUrl: string, apiKeyVariable: string | null) =>
    invoke<string[]>("list_models", { provider, role, baseUrl, apiKeyVariable }),
  getApiKeySource: (provider: ProviderId, role: Role, apiKeyVariable: string | null) =>
    invoke<ApiKeySource>("get_api_key_source", { provider, role, apiKeyVariable }),
  setApiKey: (provider: ProviderId, role: Role, apiKey: string) =>
    invoke<void>("set_api_key", { provider, role, apiKey }),
  deleteApiKey: (provider: ProviderId, role: Role) => invoke<void>("delete_api_key", { provider, role }),
  listMicrophones: () => invoke<Microphone[]>("list_microphones"),
  getPermissions: () => invoke<Permissions>("get_permissions"),
  requestAccessibility: () => invoke<boolean>("request_accessibility"),
  requestMicrophone: () => invoke<MicrophoneStatus>("request_microphone"),
  openPermissionSettings: (permission: PermissionKind) => invoke<void>("open_permission_settings", { permission }),
  getShortcutError: () => invoke<string | null>("get_shortcut_error"),
  setShortcutCapture: (capturing: boolean) => invoke<void>("set_shortcut_capture", { capturing }),
  getSettingsError: () => invoke<string | null>("get_settings_error"),
  getPendingUpdate: () => invoke<string | null>("get_pending_update"),
  restartToUpdate: () => invoke<void>("restart_to_update"),
  getPhase: () => invoke<Phase>("get_phase"),
  getLastDictation: () => invoke<Dictation | null>("get_last_dictation"),
  copyLastDictation: () => invoke<void>("copy_last_dictation"),
};

export const events = {
  onPhase: (handler: (phase: Phase) => void): Promise<UnlistenFn> =>
    listen<Phase>("dictation-phase", (event) => handler(event.payload)),
  onNotice: (handler: (notice: Notice) => void): Promise<UnlistenFn> =>
    listen<Notice>("dictation-notice", (event) => handler(event.payload)),
  onDictation: (handler: (dictation: Dictation) => void): Promise<UnlistenFn> =>
    listen<Dictation>("dictation-finished", (event) => handler(event.payload)),
  onUpdateReady: (handler: (version: string) => void): Promise<UnlistenFn> =>
    listen<string>("update-ready", (event) => handler(event.payload)),
  onSettingsChanged: (handler: (settings: Settings) => void): Promise<UnlistenFn> =>
    listen<Settings>("settings-changed", (event) => handler(event.payload)),
  onSettingsError: (handler: (error: string | null) => void): Promise<UnlistenFn> =>
    listen<string | null>("settings-error", (event) => handler(event.payload)),
  onModifierCaptured: (handler: (key: string) => void): Promise<UnlistenFn> =>
    listen<string>("modifier-key-captured", (event) => handler(event.payload)),
};

export function errorMessage(error: unknown): string {
  const message = typeof error === "string" ? error : error instanceof Error ? error.message : String(error);
  return message.charAt(0).toUpperCase() + message.slice(1);
}
