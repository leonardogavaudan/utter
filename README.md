<p align="center">
  <img src="assets/app-icon.svg" width="84" height="84" alt="Utter icon" />
</p>

<h1 align="center">Utter</h1>

<p align="center">
  <strong>Context-aware voice typing for macOS — open source, bring your own keys, no server in the middle.</strong>
</p>

<p align="center">
  <a href="https://github.com/leonardogavaudan/utter/releases/latest">Download .dmg</a>
  ·
  <a href="#install">Homebrew</a>
  ·
  <a href="#what-makes-utter-different">Why Utter</a>
  ·
  <a href="#providers">Providers</a>
  ·
  <a href="#cli-and-automation">CLI</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/settings-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/settings-light.png" />
    <img src="assets/screenshots/settings-dark.png" width="820" alt="Utter Settings showing multiple Hold and Toggle dictation shortcuts" />
  </picture>
</p>

Press a shortcut, talk, and let Utter type cleaned-up text straight at your cursor. It reads which app you are in and the text around your cursor so names, technical terms, and tone come out right the first time — without taking screenshots, creating an account, or paying a monthly subscription.

---

## Install

Install with [Homebrew](https://brew.sh):

```sh
brew install --cask leonardogavaudan/tap/utter
```

Or download the latest signed and notarized `.dmg` from [Releases](https://github.com/leonardogavaudan/utter/releases/latest) and drag **Utter** into Applications. Requires macOS 13 or later (Apple silicon and Intel) and updates itself automatically.

On first launch, a 3-step checklist walks you through:

1. Allowing **Accessibility** (so Utter can read text near your cursor and paste your dictation)
2. Allowing the **Microphone**
3. Adding a **speech-to-text API key** ([Groq's free tier](https://console.groq.com/keys) is plenty to get started)

---

## What makes Utter different

Most voice-typing tools force a trade-off: built-in OS dictation is clunky and misses context, while modern AI dictation apps charge $10–$15/month and route your audio and screen screenshots through their own servers. Utter gives you context-aware AI dictation that stays completely under your control.

| | Utter | Hosted AI dictation apps | macOS Dictation |
|---|---|---|---|
| **Cost & account** | Free, MIT open source, no account (BYOK) | Monthly subscription & account | Free |
| **Middleman server** | None — direct from your Mac to your provider | Vendor cloud server | Apple |
| **Screen context** | Text only via Accessibility (never screenshots) | Often screenshots or full-window capture | None |
| **Model choice** | Mix & match any STT + LLM (including local Ollama/LM Studio) | Locked to vendor's models | Apple only |
| **Shortcuts** | Multiple shortcuts (`🌐 Fn`, right modifiers, or combos), each Hold or Toggle | Usually one fixed trigger | One trigger |
| **Bluetooth audio** | Automatically uses Mac's built-in mic to preserve headphone quality | Often triggers low-quality headset mode | Uses default input |
| **Automation** | Full `utter` CLI + live-reloaded `settings.json` | GUI only | GUI only |

### Designed around daily ergonomics

- **Mix Hold and Toggle shortcuts freely.** Bind up to 10 shortcuts — including macOS's `🌐 Fn` key, right-hand modifiers (`Right ⌥`, `Right ⌘`, `Right ⌃`, `Right ⇧`), or any key combo — for example `🌐 Fn` as **Hold to talk** for quick replies and `⌃ ⌥ Z` as **Toggle** for hands-free paragraphs. Press `Esc` anytime to cancel. *(Tip: if you use `🌐 Fn`, set **System Settings → Keyboard → Press 🌐 key to** to **Do Nothing** so macOS doesn't switch input sources or open Emoji.)*
- **Screen-aware without screenshots.** Utter reads only visible text through the macOS Accessibility API (never pixels, never password fields, and never chat messages scrolled off screen). You choose how much context to send: visible window text, text around the cursor, app/window title only, or off.
- **Keeps your music crisp.** When you wear Bluetooth headphones, macOS drops playback quality the moment an app opens the headset mic. In **Automatic** mode, Utter records from your Mac's built-in mic instead so your audio stays untouched.
- **Works with every keyboard layout & leaves your clipboard clean.** Paste keystrokes resolve `⌘V` dynamically for your active macOS layout (QWERTY, Dvorak, Colemak, or non-Latin layouts). Pasted text is marked as transient so clipboard managers like Raycast or Maccy skip it, and your previous clipboard text is restored right after pasting. If you switched apps mid-dictation or no text field is focused, Utter safely copies the result to your clipboard and lets you know.

---

## See it in action

### Unobtrusive floating overlay

A compact status pill appears near the bottom of your active display while you talk and disappears as soon as your text is typed.

<p align="center">
  <img src="assets/screenshots/overlay-states.png" width="700" alt="Utter floating overlay states: Listening, Transcribing, and Copied to clipboard" />
</p>

### Mix any speech-to-text and cleanup model

Use fast hosted endpoints like ElevenLabs Scribe, Groq, OpenAI, Anthropic, or OpenRouter — or run cleanup locally with Ollama or LM Studio. Keys can come straight from environment variables (without touching your Keychain) or be stored securely in macOS Keychain.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/models-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/models-light.png" />
    <img src="assets/screenshots/models-dark.png" width="760" alt="Utter Models settings with ElevenLabs Scribe and Groq cleanup" />
  </picture>
</p>

### Inspect and copy your last dictation

See the cleaned result alongside the raw transcript and per-stage latency — kept in memory only, never written to disk.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/last-dictation-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/last-dictation-light.png" />
    <img src="assets/screenshots/last-dictation-dark.png" width="760" alt="Utter Last dictation view showing raw vs cleaned transcript and timings" />
  </picture>
</p>

---

## How it works

```mermaid
flowchart LR
    key([Shortcut pressed]) --> ctx[Read context<br/>app, window title,<br/>text around cursor]
    key --> mic[Record microphone]
    mic --> up([Release or toggle])
    up --> wav[Encode 16 kHz WAV]
    wav --> stt[Speech-to-text<br/>provider]
    stt --> llm[Cleanup model<br/>transcript + context + vocabulary]
    ctx --> llm
    llm --> paste[Paste at cursor<br/>and restore clipboard]
```

1. When you trigger a shortcut, Utter starts recording and, in parallel, reads the frontmost app's name, window title, text around your cursor, and visible window text through the macOS Accessibility API.
2. When you release (Hold mode) or press again (Toggle mode), the audio is resampled to 16 kHz mono WAV and sent to your speech-to-text provider along with your custom vocabulary.
3. The transcript and context go to your cleanup model to fix punctuation, strip filler words, keep self-corrections, and spell names accurately. If cleanup is disabled or fails, Utter types the raw transcript and notifies you.
4. Utter pastes the result with `⌘V` and restores your previous clipboard text. Recordings cap automatically at 5 minutes.

---

## Privacy

- **No Utter server.** Audio goes directly to your speech-to-text provider; transcript and text context go directly to your cleanup provider.
- **Text, never screenshots.** Context comes strictly from macOS Accessibility. Password fields are skipped, and off-screen content (like scrolled-away chat history) is never read.
- **Nothing saved to disk** except `settings.json`. Your last dictation stays in memory only. Logs record timings and character counts, never what you said.
- **Transient clipboard.** Clipboard history tools (Raycast, Maccy, etc.) ignore Utter's temporary paste.

---

## Providers

| Provider | Speech to text | Cleanup | API |
|---|---|---|---|
| **Groq** | Yes | Yes | OpenAI-compatible |
| **OpenAI** | Yes | Yes | OpenAI-compatible |
| **ElevenLabs** | Yes (Scribe) | No | ElevenLabs speech-to-text API |
| **Anthropic** | No | Yes | Messages API |
| **OpenRouter** | No | Yes | OpenAI-compatible |
| **Ollama** | No | Yes | OpenAI-compatible, local |
| **LM Studio** | No | Yes | OpenAI-compatible, local |
| **Custom** | Yes | Yes | Any OpenAI-compatible server |

Speech-to-text and cleanup can use different providers. A provider's API key is shared between both roles (except Custom endpoints, which keep separate keys).

Utter checks environment variables before the macOS Keychain (`GROQ_API_KEY`, `OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `ANTHROPIC_API_KEY`, `ELEVENLABS_API_KEY`, or any custom variable set under **Advanced**). Apps launched from the Dock inherit variables from `launchd` (`launchctl setenv GROQ_API_KEY ...`).

Your **Vocabulary** list is passed in each provider's native format: as the transcription prompt for OpenAI-compatible endpoints, and as keyterms for ElevenLabs (up to 100 terms of at most 5 words each; note ElevenLabs charges 20% more for keyterms).

---

## CLI and automation

Every setting can be inspected or changed from the terminal, and the running app applies valid edits immediately:

```sh
utter status                                   # settings file, shortcuts, providers, key sources
utter get shortcuts                            # print current shortcuts as JSON
utter set shortcuts '[{"keys":"Fn","trigger":"hold"},{"keys":"Control+Alt+KeyZ","trigger":"toggle"}]'
utter set transcription.provider elevenlabs    # updates address and default model too
utter set transcription.apiKeyVariable MY_KEY  # read the key from $MY_KEY
utter set cleanup.enabled false
utter key set groq < key.txt                   # store a key in the macOS Keychain
```

Homebrew links `utter` onto your `PATH`; otherwise invoke `/Applications/Utter.app/Contents/MacOS/utter`. You can also edit `~/Library/Application Support/dev.utter.desktop/settings.json` directly — Utter validates every change before applying it and keeps your last working settings if an edit is invalid.

---

## Development

Requires Rust 1.88+, [Bun](https://bun.sh), and the Xcode Command Line Tools.

```sh
bun install
bun run dev      # run with hot reload (uses terminal permissions)
bun run check    # rustfmt, clippy, all tests, TypeScript, Biome
bun run build    # release .app and .dmg in target/release/bundle
```

To test macOS permissions as a real app bundle without affecting an installed copy of Utter, build **Utter Dev** (it uses its own app ID `dev.utter.desktop.dev`, settings folder, and Keychain service):

```sh
bun run build:dev
open "target/debug/bundle/macos/Utter Dev.app"
```

<details>
<summary>Optional: create a local signing identity so permissions survive rebuilds</summary>

macOS ties Accessibility, microphone, and Keychain grants to an app's signature. Ad-hoc signatures change on every build. Creating a self-signed certificate once keeps grants across rebuilds:

```sh
openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 3650 \
  -subj "/CN=Utter Local Signing" -addext "basicConstraints=critical,CA:FALSE" \
  -addext "keyUsage=critical,digitalSignature" -addext "extendedKeyUsage=critical,codeSigning"
/usr/bin/openssl pkcs12 -export -inkey key.pem -in cert.pem -name "Utter Local Signing" -out identity.p12 -passout pass:temporary
security import identity.p12 -k ~/Library/Keychains/login.keychain-db -P temporary -T /usr/bin/codesign
rm key.pem cert.pem identity.p12

APPLE_SIGNING_IDENTITY="Utter Local Signing" bun run build:dev
```

</details>

<details>
<summary>CLI test harnesses & repository layout</summary>

Run the full transcription + cleanup pipeline on a WAV file without launching the app:

```sh
GROQ_API_KEY=... cargo run -p utter-core --example dictate_file -- recording.wav "text before the cursor"
```

Inspect what Utter reads from the currently focused text field after a 5-second delay:

```sh
cargo run -p utter-os --example inspect_context -- 5
```

| Path | What it holds |
|---|---|
| `crates/utter-core` | Pure logic: settings, provider presets, audio encoding, transcription & cleanup clients, prompt building, pipeline (tested against mock HTTP servers). |
| `crates/utter-os` | OS integration: microphone capture (`cpal`), macOS Accessibility context reading, clipboard & paste simulation, permission checks. |
| `src-tauri` | Tauri shell: tray icon, multi-shortcut registration, dictation state machine, overlay window, Keychain storage, CLI, and Tauri commands. |
| `src` | React UI for Settings and the floating overlay. `src/bindings` is generated from Rust types via `ts-rs` (`bun run bindings`). |

</details>

---

## Roadmap

Built and working on macOS today. Planned next:

- **Windows and Linux** — UI Automation context reading on Windows and AT-SPI on Linux.
- **Local speech-to-text** — on-device transcription (`whisper.cpp` or Apple's `SpeechAnalyzer`).
- **Live microphone level** — real-time audio reactive bars in the overlay.
- **Retry last recording** — keep the last recording in memory so a failed transcription can be retried.
- **Rich clipboard restore** — restore images and formatted text in addition to plain text.

## License

MIT
