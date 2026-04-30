# Pensieve

A cosmic second brain — capture thoughts, tasks, ideas, and reminders as stars in your personal night sky.

Local-only. No accounts, no servers, no cloud. Your sky lives in IndexedDB on your Mac.

## Stack

- **Vite + React + TypeScript** — UI
- **Dexie** — IndexedDB wrapper for local storage
- **Tauri** — packaging into a native macOS `.app`
- **SVG** — the starfield itself, pan/zoom rolled by hand

## First-time setup

You'll need Node 20+ and Rust (for Tauri). On macOS:

```bash
# Node — if you don't already have it
brew install node

# Rust — needed for Tauri builds
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Then in the project:
npm install
```

## Running

```bash
# Dev mode — Vite + Tauri together, with hot reload
npm run tauri:dev

# Or just the web app, in a browser tab
npm run dev

# Build a real .app bundle for macOS
npm run tauri:build
# → src-tauri/target/release/bundle/macos/Pensieve.app
```

## Project layout

```
src/
  db/              Dexie database, schema, migrations
  lib/             Pure utilities (placement, parsing, etc.)
  components/      Reusable UI pieces (CaptureBar, DetailPanel, ...)
  views/           Top-level views (Sky, List, Archive, Review)
  styles/          Global CSS, theme variables
  App.tsx          Top-level layout + view switching
  main.tsx         React entry point
src-tauri/         Tauri shell (Rust). You won't touch this much.
```

## What's built so far

- [x] Project scaffolding
- [x] Dexie schema and DB module
- [x] Capture flow (parse `#tag` and type shorthand from input)
- [x] Force-directed placement for new stars
- [x] List view (the boring-but-essential one)
- [ ] SVG starfield with pan/zoom
- [ ] Detail panel with actions
- [ ] Archive view
- [ ] Search / telescope mode
- [ ] Weekly review

See `BUILD_NOTES.md` for the suggested order of attack.
