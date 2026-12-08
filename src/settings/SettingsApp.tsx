import { type ReactNode, useEffect, useState } from "react";
import appIcon from "../../src-tauri/icons/128x128@2x.png";
import { api, events } from "../api";
import type { ContextMode } from "../bindings/ContextMode";
import type { Phase } from "../bindings/Phase";
import type { ProviderPreset } from "../bindings/ProviderPreset";
import { useTauriEvent } from "../useTauriEvent";
import { BookIcon, ClockIcon, MicIcon, ShieldIcon, SparklesIcon } from "./Icons";
import { LastDictation } from "./LastDictation";
import { Field, Section, Switch } from "./Layout";
import { MicrophoneField } from "./MicrophoneField";
import { ProviderFields } from "./ProviderFields";
import { SetupChecklist } from "./SetupChecklist";
import { Keys, ShortcutList } from "./ShortcutRecorder";
import { UpdateBanner } from "./UpdateBanner";
import { useSettings } from "./useSettings";

type TabId = "recording" | "models" | "context" | "history";

const PHASE_LABELS: Record<Phase, string> = {
  idle: "Ready",
  recording: "Listening",
  processing: "Transcribing",
};

type TabMeta = { label: string; title: string; subtitle: string; icon: () => ReactNode };

const TAB_ORDER: TabId[] = ["recording", "models", "context", "history"];

const TABS: Record<TabId, TabMeta> = {
  recording: {
    label: "Recording",
    title: "Recording",
    subtitle: "Configure your dictation shortcuts and microphone.",
    icon: MicIcon,
  },
  models: {
    label: "Models",
    title: "Models",
    subtitle: "Choose the speech-to-text and cleanup providers.",
    icon: SparklesIcon,
  },
  context: {
    label: "Context & Vocabulary",
    title: "Context & Vocabulary",
    subtitle: "Control what Utter reads on screen and custom spellings.",
    icon: BookIcon,
  },
  history: {
    label: "Last dictation",
    title: "Last dictation",
    subtitle: "Review, compare, or copy your most recent transcript.",
    icon: ClockIcon,
  },
};

const CONTEXT_OPTIONS: { value: ContextMode; title: string; description: string }[] = [
  {
    value: "screen",
    title: "Everything visible in the window",
    description:
      "Best for spelling names and terms. Reads text visible in the frontmost app nearest your cursor (up to 2,000 characters), plus the text around your cursor.",
  },
  {
    value: "cursor",
    title: "Text around the cursor",
    description: "Reads up to 400 characters before and 200 after the cursor, plus any selected text.",
  },
  {
    value: "appOnly",
    title: "App and window title",
    description: "Lets cleanup match the tone — for example casual in chat and formal in email.",
  },
  {
    value: "off",
    title: "Off",
    description: "Only the transcript and your vocabulary are sent to the cleanup model.",
  },
];

export function SettingsApp() {
  const { saved, draft, dirty, saving, loadError, saveError, shortcutError, settingsError, update, save, revert } =
    useSettings();
  const [providers, setProviders] = useState<ProviderPreset[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [activeTab, setActiveTab] = useState<TabId>("recording");

  useEffect(() => {
    void api.listProviders().then(setProviders);
    void api.getPhase().then(setPhase);
  }, []);
  useTauriEvent(events.onPhase, setPhase);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        if (!dirty || saving) return;
        event.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dirty, saving, save]);

  if (loadError) return <p className="load-error">Utter could not load its settings: {loadError}</p>;
  if (!draft || !saved || providers.length === 0) return null;

  const currentTab = TABS[activeTab];
  const vocabularyCount = draft.vocabulary.filter((term) => term.trim().length > 0).length;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="sidebar-drag" data-tauri-drag-region />

        <div className="brand" data-tauri-drag-region>
          <img className="brand-icon" src={appIcon} alt="" width={32} height={32} />
          <div className="brand-meta">
            <h1>Utter</h1>
            <span className={`status-pill status-${phase}`}>
              <span className="status-dot" aria-hidden="true" />
              {PHASE_LABELS[phase]}
            </span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Settings sections">
          {TAB_ORDER.map((id) => {
            const tab = TABS[id];
            const Icon = tab.icon;
            const hasWarning = id === "recording" && Boolean(shortcutError);
            return (
              <button
                key={id}
                type="button"
                className={`nav-item${activeTab === id ? " is-active" : ""}`}
                aria-current={activeTab === id ? "page" : undefined}
                onClick={() => setActiveTab(id)}
              >
                <span className="nav-icon">
                  <Icon />
                </span>
                <span className="nav-label">{tab.label}</span>
                {hasWarning && (
                  <>
                    <span className="nav-badge" aria-hidden="true" />
                    <span className="visually-hidden">Attention needed</span>
                  </>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="shortcut-summary">
            <span className="shortcut-summary-title">Active shortcuts</span>
            {shortcutError ? (
              <p className="shortcut-summary-error">A shortcut needs attention.</p>
            ) : (
              <ul className="shortcut-summary-list">
                {saved.shortcuts.map((binding) => (
                  <li key={binding.keys}>
                    <Keys shortcut={binding.keys} compact />
                    <span className="mode-tag">{binding.trigger === "hold" ? "Hold" : "Toggle"}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </aside>

      <div className="content-pane">
        <header className="pane-header" data-tauri-drag-region>
          <div className="pane-header-text" data-tauri-drag-region>
            <h2>{currentTab.title}</h2>
            <p>{currentTab.subtitle}</p>
          </div>
        </header>

        <main className="content-scroll">
          <div className="content-inner">
            <UpdateBanner />
            {settingsError && (
              <section className="settings-error-banner" role="alert">
                <strong>Utter could not use the latest settings.json, so it kept your last good settings.</strong>
                <span>{settingsError}</span>
              </section>
            )}
            <SetupChecklist settings={saved} onOpenModels={() => setActiveTab("models")} />

            {activeTab === "recording" && (
              <>
                <Section
                  title="Dictation shortcuts"
                  description="Assign one or more shortcuts. Mix Hold to talk and Toggle modes freely — press Escape anytime to cancel."
                >
                  <ShortcutList
                    value={draft.shortcuts}
                    shortcutError={shortcutError}
                    onChange={(shortcuts) => update((settings) => ({ ...settings, shortcuts }))}
                  />
                </Section>

                <Section title="Audio input" description="Choose which microphone Utter records from.">
                  <MicrophoneField
                    value={draft.microphone}
                    onChange={(microphone) => update((settings) => ({ ...settings, microphone }))}
                  />
                </Section>
              </>
            )}

            {activeTab === "models" && (
              <>
                <Section title="Speech to text" description="Your recording is sent here when you stop talking.">
                  <ProviderFields
                    providerRole="transcription"
                    providers={providers}
                    value={draft.transcription}
                    onChange={(endpoint) =>
                      update((settings) => ({ ...settings, transcription: { ...settings.transcription, ...endpoint } }))
                    }
                  />
                  <Field
                    label="Language"
                    hint="Optional code such as en or fr. Leave empty to detect it automatically."
                  >
                    {(control) => (
                      <input
                        {...control}
                        value={draft.transcription.language ?? ""}
                        placeholder="Auto-detect"
                        spellCheck={false}
                        onChange={(event) =>
                          update((settings) => ({
                            ...settings,
                            transcription: { ...settings.transcription, language: event.target.value || null },
                          }))
                        }
                      />
                    )}
                  </Field>
                </Section>

                <Section
                  title="Cleanup"
                  description="A language model fixes punctuation, removes filler words, and spells names using screen context."
                  action={
                    <Switch
                      label="Clean up dictations"
                      checked={draft.cleanup.enabled}
                      onChange={(enabled) =>
                        update((settings) => ({ ...settings, cleanup: { ...settings.cleanup, enabled } }))
                      }
                    />
                  }
                >
                  {draft.cleanup.enabled ? (
                    <>
                      <ProviderFields
                        providerRole="cleanup"
                        providers={providers}
                        value={draft.cleanup}
                        onChange={(endpoint) =>
                          update((settings) => ({ ...settings, cleanup: { ...settings.cleanup, ...endpoint } }))
                        }
                      />
                      <Field
                        label="Instructions"
                        hint="Optional. For example: use British spelling, or never use exclamation marks."
                      >
                        {(control) => (
                          <textarea
                            {...control}
                            rows={3}
                            value={draft.cleanup.instructions}
                            placeholder="Optional cleanup instructions…"
                            onChange={(event) =>
                              update((settings) => ({
                                ...settings,
                                cleanup: { ...settings.cleanup, instructions: event.target.value },
                              }))
                            }
                          />
                        )}
                      </Field>
                    </>
                  ) : (
                    <p className="empty">
                      Utter types the raw transcript exactly as the speech-to-text model returns it.
                    </p>
                  )}
                </Section>
              </>
            )}

            {activeTab === "context" && (
              <>
                <Section
                  title="Screen context"
                  description="What Utter reads from the active app to help the cleanup model match names and tone."
                >
                  <fieldset className="choices">
                    <legend className="visually-hidden">Context</legend>
                    {CONTEXT_OPTIONS.map((option) => (
                      <label
                        key={option.value}
                        className={`choice${draft.context === option.value ? " is-selected" : ""}`}
                      >
                        <input
                          type="radio"
                          name="context"
                          value={option.value}
                          checked={draft.context === option.value}
                          onChange={() => update((settings) => ({ ...settings, context: option.value }))}
                        />
                        <span className="choice-body">
                          <strong>{option.title}</strong>
                          <span>{option.description}</span>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                  <div className="privacy-box">
                    <span className="privacy-icon">
                      <ShieldIcon />
                    </span>
                    <p className="privacy">
                      Utter has no server. Audio goes only to your speech-to-text provider, and text and context go only
                      to your cleanup provider. Context is read through macOS Accessibility, never from screenshots, and
                      password fields are never read.
                    </p>
                  </div>
                </Section>

                <Section
                  title="Vocabulary"
                  description="Names and terms you use often. Passed to both models to get the spelling right."
                  action={<span className="count-badge">{vocabularyCount} / 200</span>}
                >
                  <textarea
                    className="vocabulary"
                    rows={6}
                    placeholder={"One per line, for example:\nPriyanka\nKubernetes"}
                    aria-label="Vocabulary, one term per line"
                    value={draft.vocabulary.join("\n")}
                    onChange={(event) =>
                      update((settings) => ({ ...settings, vocabulary: event.target.value.split("\n") }))
                    }
                  />
                </Section>
              </>
            )}

            {activeTab === "history" && (
              <Section title="Most recent transcript">
                <LastDictation />
              </Section>
            )}
          </div>
        </main>

        {(dirty || saveError) && (
          <footer className="save-bar" role="status">
            <span className={`save-bar-message${saveError ? " is-error" : ""}`}>
              {saveError ?? "You have unsaved changes."}
            </span>
            <span className="inline">
              <button type="button" className="quiet" onClick={revert} disabled={saving}>
                Revert
              </button>
              <button type="button" className="primary" onClick={() => void save()} disabled={saving || !dirty}>
                {saving ? "Saving…" : "Save changes"}
              </button>
            </span>
          </footer>
        )}
      </div>
    </div>
  );
}
