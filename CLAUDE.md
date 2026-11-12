# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What is mimiuchi

A free, customizable speech-to-text application for displaying text or relaying it to other applications (OBS, VRChat via OSC). Runs as both a web app and an Electron desktop app. The web app handles speech-to-text via the Web Speech API (browser-only); the desktop app handles OSC broadcasting and acts as a relay server.

## Commands

```bash
npm install          # install dependencies (Node 22+ required)
npm run dev          # run both electron and web dev servers
npm run build        # build and package the app (output: release/)
npm run lint         # ESLint check
npm run lint:fix     # ESLint with auto-fix
npm run preview      # preview the built app
```

There are no automated tests in this project.

## Architecture

The app is a **Vue 3 + Electron** dual-platform app:

- **Web renderer** (`src/`): Vue 3 + Vuetify 3 SPA. Handles speech-to-text, UI, settings, translation, and all user-facing features.
- **Electron main process** (`electron/main/`): Manages the BrowserWindow, OSC messaging (via `node-osc`), a local WebSocket relay server, system tray, and IPC handlers.
- **Electron preload** (`electron/preload/`): Exposes a safe `contextBridge` API (`window.ipcRenderer`) so the renderer can call main-process features.
- **Translation Web Worker** (`src/workers/translation.worker.ts`): Runs `@huggingface/transformers` (NLLB-200 model) off the main thread. Tourne dans un **Web Worker browser** — le bon device de fallback est `'wasm'` (WebAssembly), pas `'cpu'`. `'wasm'` et `'cpu'` désignent tous deux le CPU mais `'wasm'` est le backend natif du browser, tandis que `'cpu'` est le backend ONNX Runtime natif, pertinent uniquement en Node.js/Electron. L'ancien worker (v2.x) tournait dans un Worker Thread Node.js et utilisait `@xenova/transformers` ; le worker actuel est un Web Worker browser et utilise `@huggingface/transformers` v3.

### Data flow for OSC (e.g. VRChat)

```
browser (Web Speech API) → WebSocket → Electron relay server → OSC → VRChat
```

The web app sends text events over WebSocket to the desktop app, which forwards them via OSC. This two-app architecture exists because Web Speech API is free but disabled in Electron's Chromium.

### State management

Pinia stores in `src/stores/` persist to `localStorage` (web) or `electron-store` (desktop). Key stores:
- `speech` — STT/TTS settings and current transcription state
- `connections` — OBS WebSocket, custom WebSocket, webhook, and relay server configs
- `osc` — OSC trigger mappings
- `translation` — translation settings and model state
- `appearance` — theme and UI customization
- `logs` — transcript history
- `word_replace` — text substitution rules

### IPC events (Electron renderer ↔ main)

Text events: `send-text-event`, `receive-text-event`, `typing-text-event`
Window: `close_app`, `toggle_maximize`, `minimize`
OSC: `send-osc-message`
WebSocket server: `start-mimiuchi-websocketserver`, `close-mimiuchi-websocketserver`
Updates: `update-check`

### Routing and pages

Two top-level pages (`src/pages/`): `Home` (the text display + mic controls) and `Settings` (nested settings panels). Routing is handled by Vue Router (`src/plugins/router.ts`).

### Themes and localization

- 8 built-in themes in `src/plugins/themes/`
- 4 UI languages in `src/plugins/localization/` (en, es, ja, zh)

### Build configuration

- `vite.config.ts` — Vite + electron-vite plugin + Vuetify plugin; `@/` alias → `src/`
- `electron-builder.json5` — packaging targets (DMG/Mac, NSIS/Windows, AppImage/Linux)
- Multiple `tsconfig*.json` files for app, electron main, and node contexts
